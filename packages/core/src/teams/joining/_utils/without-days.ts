import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";

type Days = { from: Date; to: Date };

/** What's left of some days without others, both ends of each included. */
export function withoutDays(days: Days, others: readonly Days[]): Days[] {
  return others
    .filter(({ from, to }) => from <= to)
    .reduce(
      (left, { from, to }) =>
        left
          .flatMap((some) => [
            { from: some.from, to: earliest(some.to, addDays(from, -1)) },
            { from: latest(some.from, addDays(to, 1)), to: some.to },
          ])
          .filter((some) => some.from <= some.to),
      [days],
    );
}
