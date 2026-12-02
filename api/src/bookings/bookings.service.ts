import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { BookingStatus } from "../generated/prisma/enums.js";
import { CreateBookingDto } from "./dto/create-booking.dto.js";

const MAX_LIST_SIZE = 200;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const WITH_SPACE = {
  space: { select: { id: true, name: true, seats: true } },
} as const;

const WITH_SPACE_AND_USER = {
  ...WITH_SPACE,
  user: { select: { id: true, name: true, email: true } },
} as const;

@Injectable()
export class BookingsService {
  constructor(private prisma: PrismaService) {}

  listSpaces() {
    return this.prisma.space.findMany({ orderBy: { name: "asc" } });
  }

  async create(userId: number, dto: CreateBookingDto) {
    // Zero padded times compare correctly as plain text.
    if (dto.endTime <= dto.startTime) {
      throw new BadRequestException("endTime must be later than startTime");
    }

    // One day of slack, because the server clock is UTC and the patron may be in another zone.
    const earliestDate = new Date(Date.now() - MS_PER_DAY).toISOString().slice(0, 10);
    if (dto.date < earliestDate) {
      throw new BadRequestException("date cannot be in the past");
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Lock this space row. A second request for the same space waits here
        // until this transaction ends, so two patrons cannot take the same slot.
        const locked = await tx.$queryRaw<{ id: number }[]>`
          SELECT id FROM "Space" WHERE id = ${dto.spaceId} FOR UPDATE
        `;
        if (locked.length === 0) {
          throw new NotFoundException(`Space ${dto.spaceId} not found`);
        }

        // Two ranges overlap when each one starts before the other ends.
        const clash = await tx.booking.findFirst({
          where: {
            spaceId: dto.spaceId,
            date: dto.date,
            status: BookingStatus.CONFIRMED,
            startTime: { lt: dto.endTime },
            endTime: { gt: dto.startTime },
          },
        });
        if (clash) {
          throw new ConflictException(
            `This space is already booked from ${clash.startTime} to ${clash.endTime} on ${clash.date}`,
          );
        }

        return tx.booking.create({
          data: {
            spaceId: dto.spaceId,
            userId,
            date: dto.date,
            startTime: dto.startTime,
            endTime: dto.endTime,
          },
          include: WITH_SPACE,
        });
      },
      { maxWait: 10000, timeout: 20000 },
    );
  }

  findMine(userId: number) {
    return this.prisma.booking.findMany({
      where: { userId },
      include: WITH_SPACE,
      orderBy: [{ date: "desc" }, { startTime: "desc" }],
      take: MAX_LIST_SIZE,
    });
  }

  async findAll(date?: string) {
    if (date && !DATE_PATTERN.test(date)) {
      throw new BadRequestException("date must look like 2026-12-05");
    }

    return this.prisma.booking.findMany({
      where: date ? { date } : {},
      include: WITH_SPACE_AND_USER,
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: MAX_LIST_SIZE,
    });
  }

  async cancelOwn(userId: number, id: number) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });
    // Another patron's booking gets the same answer as a missing one.
    if (!booking || booking.userId !== userId) {
      throw new NotFoundException(`Booking ${id} not found`);
    }

    // Change the status only if it is still CONFIRMED.
    const result = await this.prisma.booking.updateMany({
      where: { id, status: BookingStatus.CONFIRMED },
      data: { status: BookingStatus.CANCELLED },
    });
    if (result.count === 0) {
      throw new ConflictException("This booking is already cancelled");
    }

    return this.prisma.booking.findUniqueOrThrow({
      where: { id },
      include: WITH_SPACE,
    });
  }
}
