import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { BorrowStatus } from "../generated/prisma/enums.js";
import { CreateBorrowRequestDto } from "./dto/create-borrow-request.dto.js";
import { calculateFine } from "./fine-calculator.js";

const LOAN_DAYS = 14;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_LIST_SIZE = 200;

// A patron may hold only one open request per book.
const OPEN_STATUSES = [
  BorrowStatus.REQUESTED,
  BorrowStatus.APPROVED,
  BorrowStatus.BORROWED,
  BorrowStatus.OVERDUE,
];

const ALLOWED_TRANSITIONS: Record<BorrowStatus, BorrowStatus[]> = {
  REQUESTED: [BorrowStatus.APPROVED, BorrowStatus.CANCELLED],
  APPROVED: [BorrowStatus.BORROWED, BorrowStatus.CANCELLED],
  BORROWED: [BorrowStatus.RETURNED, BorrowStatus.OVERDUE],
  OVERDUE: [BorrowStatus.RETURNED],
  RETURNED: [],
  CANCELLED: [],
};

const WITH_USER = {
  user: { select: { id: true, name: true, email: true } },
} as const;

@Injectable()
export class BorrowRequestsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: number, dto: CreateBorrowRequestDto) {
    const book = await this.prisma.book.findUnique({ where: { id: dto.bookId } });
    if (!book) throw new NotFoundException(`Book ${dto.bookId} not found`);

    const open = await this.prisma.borrowRequest.findFirst({
      where: { userId, bookId: book.id, status: { in: OPEN_STATUSES } },
    });
    if (open) {
      throw new ConflictException("You already have an open request for this book");
    }

    // Copy the title and author now. The request keeps them even if the book changes.
    return this.prisma.borrowRequest.create({
      data: {
        userId,
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author,
      },
    });
  }

  findMine(userId: number) {
    return this.prisma.borrowRequest.findMany({
      where: { userId },
      orderBy: { requestDate: "desc" },
    });
  }

  async findAll(status?: string) {
    if (status && !Object.values(BorrowStatus).includes(status as BorrowStatus)) {
      throw new BadRequestException(
        `status must be one of: ${Object.values(BorrowStatus).join(", ")}`,
      );
    }

    return this.prisma.borrowRequest.findMany({
      where: status ? { status: status as BorrowStatus } : {},
      include: WITH_USER,
      orderBy: { requestDate: "desc" },
      take: MAX_LIST_SIZE,
    });
  }

  async cancelOwn(userId: number, id: number) {
    const request = await this.prisma.borrowRequest.findUnique({ where: { id } });
    // Another patron's request gets the same answer as a missing one.
    if (!request || request.userId !== userId) {
      throw new NotFoundException(`Borrow request ${id} not found`);
    }
    return this.updateStatus(id, BorrowStatus.CANCELLED);
  }

  async updateStatus(id: number, newStatus: BorrowStatus) {
    // The database is far away, so give the transaction more time than the 5 second default.
    return this.prisma.$transaction(
      async (tx) => {
        const request = await tx.borrowRequest.findUnique({ where: { id } });
        if (!request) throw new NotFoundException(`Borrow request ${id} not found`);

        const allowed = ALLOWED_TRANSITIONS[request.status];
        if (!allowed.includes(newStatus)) {
          throw new ConflictException(
            `A ${request.status} request cannot change to ${newStatus}. Allowed: ${
              allowed.join(", ") || "none"
            }`,
          );
        }

        const now = new Date();
        const data: {
          status: BorrowStatus;
          dueDate?: Date;
          returnDate?: Date;
          fineAmount?: number;
        } = { status: newStatus };

        if (newStatus === BorrowStatus.BORROWED) {
          data.dueDate = new Date(now.getTime() + LOAN_DAYS * MS_PER_DAY);
        }
        if (newStatus === BorrowStatus.RETURNED) {
          data.returnDate = now;
          // The fine comes from the stored due date and the server clock, never from the client.
          data.fineAmount = request.dueDate ? calculateFine(request.dueDate, now) : 0;
        }

        // Change the status only if nobody changed it first.
        const claimed = await tx.borrowRequest.updateMany({
          where: { id, status: request.status },
          data,
        });
        if (claimed.count === 0) {
          throw new ConflictException(
            "This request was changed by someone else. Reload and try again.",
          );
        }

        const bookId = request.bookId;

        if (newStatus === BorrowStatus.APPROVED) {
          if (bookId === null) {
            throw new ConflictException("This book was removed from the catalog");
          }
          const reserved = await tx.book.updateMany({
            where: { id: bookId, availableCopies: { gt: 0 } },
            data: { availableCopies: { decrement: 1 } },
          });
          if (reserved.count === 0) {
            throw new ConflictException("No copies of this book are available right now");
          }
        }

        const releasesCopy =
          newStatus === BorrowStatus.RETURNED ||
          (newStatus === BorrowStatus.CANCELLED &&
            request.status === BorrowStatus.APPROVED);

        if (bookId !== null && releasesCopy) {
          await tx.book.updateMany({
            where: { id: bookId },
            data: { availableCopies: { increment: 1 } },
          });
        }

        return tx.borrowRequest.findUniqueOrThrow({
          where: { id },
          include: WITH_USER,
        });
      },
      { maxWait: 10000, timeout: 20000 },
    );
  }
}
