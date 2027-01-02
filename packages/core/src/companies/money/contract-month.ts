import { addDays, addMonths, countWholeMonths } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type Contract, getStart } from "../../contracts/contract";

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

type Month = { contract: Contract; endsAt: Date; startsAt: Date; subscriptionId: string };

/** Every month a contract had until now, the one it's in too. None when another took its place from its first day. */
export function listContractMonths(contract: Contract, now: Date): Month[] {
  const { state, stopsOn, subscriptionId, timeZone } = contract;
  const startsAt = getStart(contract);

  if (state !== "agreed" || !startsAt || !subscriptionId || startsAt > now) {
    return [];
  }

  const over = stopsOn && getStartOfLocalDay({ localDate: addDays(stopsOn, 1), timeZone });
  const until = over && over <= now ? new Date(over.getTime() - 1) : now;
  const months: Month[] = [];

  for (let moment = startsAt; moment <= until; moment = months.at(-1)?.endsAt ?? now) {
    const month = getContractMonth({ now: moment, startsAt, timeZone });
    months.push({ ...month, contract, subscriptionId });
  }

  return months;
}
