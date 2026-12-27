import { describe, expect, it } from "vitest";
import { DAILY_QUOTES, getQuoteForDay } from "./quotes";

describe("daily quotes", () => {
  it("has a different, complete quote for each of the 48 days", () => {
    expect(DAILY_QUOTES).toHaveLength(48);
    expect(new Set(DAILY_QUOTES.map(q => q.text)).size).toBe(48);
    for (const { text, source } of DAILY_QUOTES) {
      expect(text).toMatch(/^[A-Z].*[.?]$/);
      expect(source).not.toBe("");
    }
  });
  it("wraps after a full cycle", () => {
    expect(getQuoteForDay(49)).toBe(getQuoteForDay(1));
  });
});
