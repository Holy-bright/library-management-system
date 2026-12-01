import { IsEnum } from "class-validator";
import { BorrowStatus } from "../../generated/prisma/enums.js";

export class UpdateBorrowStatusDto {
  @IsEnum(BorrowStatus)
  status!: BorrowStatus;
}
