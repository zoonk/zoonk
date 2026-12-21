import { vi } from "vitest";

/** "Today" choices are kept by date, so a test that crosses midnight would lose them mid-test. */
export function startTodayAtNoon() {
  const noon = new Date();
  noon.setHours(12, 0, 0, 0);
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
  vi.setSystemTime(noon);
}
