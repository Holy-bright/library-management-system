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
import { BorrowRequestsService } from "./borrow-requests.service.js";
import { CreateBorrowRequestDto } from "./dto/create-borrow-request.dto.js";
import { UpdateBorrowStatusDto } from "./dto/update-borrow-status.dto.js";
import { JwtAuthGuard } from "../auth/jwt-auth.guard.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.decorator.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AuthUser } from "../auth/jwt.strategy.js";

// No base path here. Each route spells out its full path,
// so patron routes and /admin routes can live in one controller.
@Controller()
export class BorrowRequestsController {
  constructor(private borrowRequestsService: BorrowRequestsService) {}

  @UseGuards(JwtAuthGuard)
  @Post("borrow-requests")
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBorrowRequestDto) {
    return this.borrowRequestsService.create(user.userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get("borrow-requests/mine")
  findMine(@CurrentUser() user: AuthUser) {
    return this.borrowRequestsService.findMine(user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch("borrow-requests/:id/cancel")
  cancel(@CurrentUser() user: AuthUser, @Param("id", ParseIntPipe) id: number) {
    return this.borrowRequestsService.cancelOwn(user.userId, id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("LIBRARIAN")
  @Get("admin/borrow-requests")
  findAll(@Query("status") status?: string) {
    return this.borrowRequestsService.findAll(status);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("LIBRARIAN")
  @Patch("admin/borrow-requests/:id")
  updateStatus(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateBorrowStatusDto,
  ) {
    return this.borrowRequestsService.updateStatus(id, dto.status);
  }
}
