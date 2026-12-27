import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectNewlyUnlocked } from "./milestones";
import type { SessionRecord } from "./storage";

const sit = (date: Date): SessionRecord => ({ id: date.toISOString(), date: date.toISOString(), durationMin: 11, feeling: "" });

describe("day streaks", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("follow the local calendar, whatever the hour", () => {
    const at = (n: number, hour: number) => new Date(2026, 11, n, hour, 30);
    vi.setSystemTime(at(27, 23));
    expect(detectNewlyUnlocked([sit(at(26, 1)), sit(at(25, 23))], sit(at(27, 23)))).toContain("streak-3");
    vi.setSystemTime(at(27, 1));
    expect(detectNewlyUnlocked([sit(at(26, 23)), sit(at(25, 1))], sit(at(27, 1)))).toContain("streak-3");
    expect(detectNewlyUnlocked([sit(at(25, 12)), sit(at(24, 12))], sit(at(27, 1)))).not.toContain("streak-3");
  });
});
