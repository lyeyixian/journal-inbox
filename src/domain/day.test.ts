import { describe, expect, it } from "vitest";
import { dayBefore, dayOf } from "./day.ts";

describe("dayOf", () => {
  it("rolls over at Singapore midnight, not UTC midnight", () => {
    expect(dayOf(new Date("2026-09-17T15:59:59Z"))).toBe("2026-09-17");
    expect(dayOf(new Date("2026-09-17T16:00:00Z"))).toBe("2026-09-18");
  });
});

describe("dayBefore", () => {
  it("steps back across a month and a year", () => {
    expect(dayBefore("2026-09-23")).toBe("2026-09-22");
    expect(dayBefore("2026-03-01")).toBe("2026-02-28");
    expect(dayBefore("2027-01-01")).toBe("2026-12-31");
  });
});
