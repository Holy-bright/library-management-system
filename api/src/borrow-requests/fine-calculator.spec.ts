import { describe, expect, it } from "vitest";
import { calculateFine } from "./fine-calculator.js";

describe("calculateFine", () => {
  it("returns 0 when returned on time", () => {
    const due = new Date("2026-01-10");
    const returned = new Date("2026-01-10");
    expect(calculateFine(due, returned)).toBe(0);
  });

  it("returns 0 when returned early", () => {
    const due = new Date("2026-01-10");
    const returned = new Date("2026-01-08");
    expect(calculateFine(due, returned)).toBe(0);
  });

  it("charges 10 for each day late by default", () => {
    const due = new Date("2026-01-10");
    const returned = new Date("2026-01-13");
    expect(calculateFine(due, returned)).toBe(30);
  });

  it("counts a partial day as a full day", () => {
    const due = new Date("2026-01-10T00:00:00Z");
    const returned = new Date("2026-01-10T01:00:00Z");
    expect(calculateFine(due, returned)).toBe(10);
  });

  it("uses a custom daily rate", () => {
    const due = new Date("2026-01-10");
    const returned = new Date("2026-01-12");
    expect(calculateFine(due, returned, 25)).toBe(50);
  });

  it("throws when the rate is negative", () => {
    const due = new Date("2026-01-10");
    expect(() => calculateFine(due, due, -5)).toThrow(RangeError);
  });

  it("throws when a date is invalid", () => {
    const due = new Date("2026-01-10");
    expect(() => calculateFine(due, new Date("not a date"))).toThrow(RangeError);
  });
});
