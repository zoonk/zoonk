import { vi } from "vitest";

/** Stops the clock at `now` until the test ends, when the setup makes it real again. */
export function freezeClock(now = new Date()): void {
  vi.useFakeTimers({ now, toFake: ["Date"] });
}
