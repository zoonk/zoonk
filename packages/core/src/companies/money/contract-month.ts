import { addMonths } from "@zoonk/utils/calendar-day";

const MONTHS_PER_YEAR = 12;

function countMonths(from: Date, to: Date): number {
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * MONTHS_PER_YEAR +
    to.getUTCMonth() -
    from.getUTCMonth()
  );
}

/**
 * Counted from the contract's first moment, so no job has to move it forward. The contract's last day isn't
 * here: nothing closes on it until our team ends the contract.
 */
export function getContractMonth({ now, startsAt }: { now: Date; startsAt: Date }): {
  endsAt: Date;
  startsAt: Date;
} {
  const months = countMonths(startsAt, now);
  const current = addMonths(startsAt, months) > now ? months - 1 : months;
  return { endsAt: addMonths(startsAt, current + 1), startsAt: addMonths(startsAt, current) };
}
