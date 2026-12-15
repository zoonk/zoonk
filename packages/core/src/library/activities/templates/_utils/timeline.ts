type Placement = { id: string; year: number };
type Axis = { start: number; end: number };
type Timeline = Axis & { events: readonly Placement[]; anchors: readonly { year: number }[] };

const POSITIONS = 100;
/* oxlint-disable-next-line no-magic-numbers -- Round increments for the timeline control. */
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

export function yearIndex(year: number): number {
  return year > 0 ? year - 1 : year;
}

export function yearAtIndex(index: number): number {
  return index >= 0 ? index + 1 : index;
}

export function yearStep({ start, end }: Axis): number {
  const rough = (yearIndex(end) - yearIndex(start)) / POSITIONS;
  return STEPS.find((step) => step >= rough) ?? Math.ceil(rough);
}

/** One scale step either way, stopping before an anchor or halfway to another event. */
export function timelineTargets(fields: Timeline) {
  const step = yearStep(fields);
  const anchors = fields.anchors.map((anchor) => yearIndex(anchor.year));
  const dates = fields.events.map((event) => yearIndex(event.year));

  function target({ id, year }: Placement) {
    const date = yearIndex(year);
    const midpoints = dates.filter((other) => other !== date).map((other) => (date + other) / 2);
    const limits = [...midpoints, ...anchors];
    const radius = anchors.includes(date) ? 0 : step;

    const min = Math.max(
      yearIndex(fields.start),
      date - radius,
      ...limits.filter((limit) => limit < date).map((limit) => Math.floor(limit) + 1),
    );

    const max = Math.min(
      yearIndex(fields.end),
      date + radius,
      ...limits.filter((limit) => limit > date).map((limit) => Math.ceil(limit) - 1),
    );

    return { id, max: yearAtIndex(max), min: yearAtIndex(min), year };
  }

  return fields.events.map(target);
}

export function timelineOrder(events: readonly Placement[]): string[] {
  return events.toSorted((a, b) => a.year - b.year).map(({ id }) => id);
}

export function timelineHits({
  placements,
  targets,
}: {
  placements: readonly Placement[];
  targets: readonly { id: string; max: number; min: number }[];
}): Set<string> {
  const guesses = new Map(placements.map(({ id, year }) => [id, year]));
  const hits = new Set<string>();

  for (const { id, min, max } of targets) {
    const year = guesses.get(id);

    if (year !== undefined && year !== 0 && Number.isInteger(year) && year >= min && year <= max) {
      hits.add(id);
    }
  }

  return hits;
}
