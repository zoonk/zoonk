import { addMonths, countWholeMonths } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";

/**
 * Counted from the contract's first day on the customer's own calendar, so no job has to move it forward and a
 * clock that changes in March moves no day. The contract's last day isn't here: nothing closes on it until our
 * team ends the contract.
 */
export function getContractMonth({
  now,
  startsAt,
  timeZone,
}: {
  now: Date;
  startsAt: Date;
  timeZone: string;
}): { endsAt: Date; startsAt: Date } {
  const firstDay = getDateInTimeZone({ date: startsAt, timeZone });
  const current = countWholeMonths(firstDay, getDateInTimeZone({ date: now, timeZone }));

  const startOf = (month: number) =>
    month === 0
      ? startsAt
      : getStartOfLocalDay({ localDate: addMonths(firstDay, month), timeZone });

  return { endsAt: startOf(current + 1), startsAt: startOf(current) };
}
