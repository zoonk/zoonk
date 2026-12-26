import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { vi } from "vitest";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";

/** The learner's day at `now`, for a test that mocks `progress/get-request-date-context`. */
export function mockProgressDay(now = new Date(), timeZone = "UTC"): void {
  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: getDateInTimeZone({ date: now, timeZone }),
    currentInstant: now,
    timeZone,
  });
}
