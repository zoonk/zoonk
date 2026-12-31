import { vi } from "vitest";

export const MONDAY = "2026-09-14";

const BEFORE_SCHOOL = new Date("2026-09-14T11:00:00Z");

/** A Monday before school. The test's own `afterEach` puts the real clock back. */
export function setEarlyMonday(): void {
  vi.useFakeTimers({ now: BEFORE_SCHOOL, toFake: ["Date"] });
}
