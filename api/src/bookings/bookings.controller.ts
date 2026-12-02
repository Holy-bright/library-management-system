import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { BookingsService } from "./bookings.service.js";
import { CreateBookingDto } from "./dto/create-booking.dto.js";
import { JwtAuthGuard } from "../auth/jwt-auth.guard.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.decorator.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AuthUser } from "../auth/jwt.strategy.js";

// Full paths on each route, so patron routes and /admin routes share one controller.
@Controller()
export class BookingsController {
  constructor(private bookingsService: BookingsService) {}

  @UseGuards(JwtAuthGuard)
  @Get("bookings/spaces")
  listSpaces() {
    return this.bookingsService.listSpaces();
  }

  @UseGuards(JwtAuthGuard)
  @Post("bookings")
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBookingDto) {
    return this.bookingsService.create(user.userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get("bookings/mine")
  findMine(@CurrentUser() user: AuthUser) {
    return this.bookingsService.findMine(user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch("bookings/:id/cancel")
  cancel(@CurrentUser() user: AuthUser, @Param("id", ParseIntPipe) id: number) {
    return this.bookingsService.cancelOwn(user.userId, id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("LIBRARIAN")
  @Get("admin/bookings")
  findAll(@Query("date") date?: string) {
    return this.bookingsService.findAll(date);
  }
}
