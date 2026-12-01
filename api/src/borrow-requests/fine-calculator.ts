const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Fine for a late return. Any part of a day counts as a full day.
 * Returns 0 when the book comes back on time or early.
 */
export function calculateFine(
  dueDate: Date,
  returnDate: Date,
  ratePerDay: number = 10,
): number {
  if (Number.isNaN(dueDate.getTime()) || Number.isNaN(returnDate.getTime())) {
    throw new RangeError("dueDate and returnDate must be valid dates");
  }
  if (ratePerDay < 0) {
    throw new RangeError("ratePerDay cannot be negative");
  }

  const daysLate = Math.max(
    0,
    Math.ceil((returnDate.getTime() - dueDate.getTime()) / MS_PER_DAY),
  );
  return daysLate * ratePerDay;
}
