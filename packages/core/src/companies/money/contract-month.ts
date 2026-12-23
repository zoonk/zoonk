const MONTHS_PER_YEAR = 12;

/** The same moment some months later, or that month's last day when it has no such day. */
function addMonths(from: Date, months: number): Date {
  const day = Math.min(
    from.getUTCDate(),
    new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months + 1, 0)).getUTCDate(),
  );

  const moved = new Date(from);
  moved.setUTCMonth(from.getUTCMonth() + months, day);
  return moved;
}

function countMonths(from: Date, to: Date): number {
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * MONTHS_PER_YEAR +
    to.getUTCMonth() -
    from.getUTCMonth()
  );
}

/**
 * The month of a contract that `now` is in, counted from its first moment, so no job has to move it forward. The
 * contract's last day isn't here: nothing closes on it until our team ends the contract.
 */
export function getContractMonth({ now, startsAt }: { now: Date; startsAt: Date }): {
  endsAt: Date;
  startsAt: Date;
} {
  const months = countMonths(startsAt, now);
  const current = addMonths(startsAt, months) > now ? months - 1 : months;
  return { endsAt: addMonths(startsAt, current + 1), startsAt: addMonths(startsAt, current) };
}
