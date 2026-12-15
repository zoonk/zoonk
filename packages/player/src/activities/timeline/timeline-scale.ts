import {
  yearAtIndex,
  yearIndex,
  yearStep,
} from "@zoonk/core/library/activities/templates/_utils/timeline";
import { niceTicks } from "@zoonk/utils/plot-scale";

const TICK_COUNT = 5;
const ROUND_FROM = 100;
const SIGNIFICANT_DIGITS = 2;

type YearLabel = { era: "bce" | "ce" | null; year: number };

export function yearLabel(year: number, axis: { start: number }): YearLabel {
  if (year < 0) {
    return { era: "bce", year: -year };
  }

  return { era: axis.start < 0 ? "ce" : null, year };
}

/** There is no year 0, so the turn of the era is labeled with its first year, 1 CE. */
export function yearTicks(start: number, end: number): number[] {
  return [
    ...new Set(
      niceTicks([start, end], TICK_COUNT)
        .filter((tick) => Number.isInteger(tick))
        .map((tick) => (tick === 0 ? 1 : tick)),
    ),
  ].filter((tick) => tick >= start && tick <= end);
}

type Axis = { end: number; start: number };

export function moveYear({ year, by, axis }: { year: number; by: number; axis: Axis }): number {
  return Math.min(axis.end, Math.max(axis.start, yearAtIndex(yearIndex(year) + by)));
}

export function snapYear({ share, axis }: { share: number; axis: Axis }): number {
  const step = yearStep(axis);
  const span = yearsBetween(axis.start, axis.end);
  const by = share >= 1 ? span : Math.round((share * span) / step) * step;
  return moveYear({ axis, by, year: axis.start });
}

export function roundedGap(gap: number): number {
  const size = Math.abs(gap);

  if (size < ROUND_FROM) {
    return size;
  }

  return Number(size.toPrecision(SIGNIFICANT_DIGITS));
}

export function yearsBetween(first: number, second: number): number {
  return Math.abs(yearIndex(first) - yearIndex(second));
}

export function spreadLabels({
  bottom,
  gap,
  positions,
  top,
}: {
  bottom: number;
  gap: number;
  positions: readonly number[];
  top: number;
}): number[] {
  const order = positions
    .map((position, index) => ({ index, position }))
    .toSorted((a, b) => a.position - b.position);

  const downward: number[] = [];

  for (const item of order) {
    const previous = downward.at(-1);
    downward.push(Math.max(item.position, top, previous === undefined ? top : previous + gap));
  }

  const upward = [...downward];

  for (const index of [...upward.keys()].toReversed()) {
    const next = upward[index + 1];

    upward[index] = Math.min(
      upward[index] ?? bottom,
      bottom,
      next === undefined ? bottom : next - gap,
    );
  }

  const byIndex = new Map(
    order.map((item, sorted) => [item.index, upward[sorted] ?? item.position]),
  );

  return positions.map((position, index) => byIndex.get(index) ?? position);
}
