import { type ActivityContentFor } from "./activity-templates";

type Passage = { id: string; text: string; occurrence?: number };

function passageStart(excerpt: string, { text, occurrence = 1 }: Passage) {
  if (!text) {
    return -1;
  }

  let start = excerpt.indexOf(text);

  for (let index = 1; index < occurrence && start !== -1; index += 1) {
    start = excerpt.indexOf(text, start + text.length);
  }

  return start;
}

type PassageRange = { end: number; id: string; start: number };

export type ExcerptSegment = { passageId: string | null; text: string };

function locatePassages(excerpt: string, passages: readonly Passage[]): PassageRange[] {
  return passages
    .map((passage) => ({
      id: passage.id,
      start: passageStart(excerpt, passage),
      text: passage.text,
    }))
    .filter((range) => range.start !== -1 && range.text.length > 0)
    .map((range) => ({ end: range.start + range.text.length, id: range.id, start: range.start }))
    .toSorted((first, second) => first.start - second.start);
}

export function passageProblem(excerpt: string, passages: readonly Passage[]) {
  const ranges = locatePassages(excerpt, passages);

  if (ranges.length !== passages.length) {
    return "A passage isn't quoted from its excerpt";
  }

  if (ranges.some((range, index) => index > 0 && range.start < (ranges[index - 1]?.end ?? 0))) {
    return "Two passages share words, so each passage must be a separate part of the excerpt";
  }

  const boundaries = new Set([excerpt.length]);

  for (const part of new Intl.Segmenter().segment(excerpt)) {
    boundaries.add(part.index);
  }

  return ranges.every(({ start, end }) => boundaries.has(start) && boundaries.has(end))
    ? null
    : "Quote whole characters, including their accents.";
}

export function readMarks(
  fields: ActivityContentFor<"markText">["fields"],
  ids: readonly string[],
) {
  const marked = new Set(ids);
  const found: string[] = [];
  const missed: string[] = [];
  const wrong: string[] = [];

  for (const { id, target } of fields.passages) {
    if (marked.has(id)) {
      (target ? found : wrong).push(id);
    } else if (target) {
      missed.push(id);
    }
  }

  const total = found.length + missed.length;

  const valid =
    marked.size === ids.length && found.length + wrong.length === ids.length && ids.length <= total;

  return {
    complete: valid && ids.length === total,
    readings: { found, kind: "markText" as const, missed, wrong },
    total,
    valid,
  };
}

export function splitExcerpt(excerpt: string, passages: readonly Passage[]): ExcerptSegment[] {
  const ranges: PassageRange[] = [];

  for (const range of locatePassages(excerpt, passages)) {
    if (range.start >= (ranges.at(-1)?.end ?? 0)) {
      ranges.push(range);
    }
  }

  const segments = ranges.flatMap((range, index) => {
    const previousEnd = ranges[index - 1]?.end ?? 0;
    const before = excerpt.slice(previousEnd, range.start);

    return [
      ...(before ? [{ passageId: null, text: before }] : []),
      { passageId: range.id, text: excerpt.slice(range.start, range.end) },
    ];
  });

  const rest = excerpt.slice(ranges.at(-1)?.end ?? 0);
  return rest ? [...segments, { passageId: null, text: rest }] : segments;
}
