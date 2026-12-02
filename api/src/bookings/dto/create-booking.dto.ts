import { IsInt, IsISO8601, Matches, Min } from "class-validator";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateBookingDto {
  @IsInt()
  @Min(1)
  spaceId!: number;

  // Shape first, then a real calendar date. This rejects 2026-13-45.
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "date must look like 2026-12-05" })
  @IsISO8601({ strict: true }, { message: "date must be a real calendar date" })
  date!: string;

  @Matches(TIME_PATTERN, { message: "startTime must look like 09:30 on a 24 hour clock" })
  startTime!: string;

  @Matches(TIME_PATTERN, { message: "endTime must look like 11:00 on a 24 hour clock" })
  endTime!: string;
}
