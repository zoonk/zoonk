import { MS_PER_DAY } from "@zoonk/utils/date";
import { vi } from "vitest";
import { mockProgressDay } from "../../_test-utils/progress-day";

/** Days counted from `today`, and a clock that stops at noon of one of them. */
export function planClock(today: Date) {
  const day = (offset: number) => new Date(today.getTime() + offset * MS_PER_DAY);

  const setClock = (offset: number) => {
    const now = new Date(day(offset).getTime() + 12 * 60 * 60 * 1000);
    vi.setSystemTime(now);
    mockProgressDay(now);
  };

  return { day, setClock };
}
