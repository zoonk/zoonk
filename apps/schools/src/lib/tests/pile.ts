import { type SheetReading } from "@/camera/sheets.worker";

type Row = SheetReading["rows"][number];

/** One page of a sheet, read. `null` on a row is a blank. */
export type PageRead = {
  /** Rows where a person says two bubbles are meant. */
  both: ReadonlySet<number>;
  choices: ReadonlyMap<number, number | null>;
  /** Where its student wrote their name, on a sheet printed with none. */
  nameStrip: string | null;
  page: number;
  /** What was written, by question. Null for a box left empty. */
  pictures: ReadonlyMap<number, string | null>;
  sheet: number;
  variant: string;
};

/** A row nobody could be sure of, with how dark each of its bubbles was read. */
export type Doubt = { marks: number[]; number: number };

/** What's being held in front of the camera, over the last few frames. */
export type Look = { key: string; readings: readonly SheetReading[] };

/** Two frames that say the same are an answer. After this many that don't, a person looks. */
export const FRAMES_TO_SETTLE = 5;

function toKey({ page, sheet }: SheetReading): string {
  return `${sheet}:${page}`;
}

function countDoubts({ rows }: SheetReading): number {
  return rows.filter(({ isDoubtful }) => isDoubtful).length;
}

function saysTheSame(a: SheetReading, b: SheetReading): boolean {
  return (
    countDoubts(a) === 0 &&
    countDoubts(b) === 0 &&
    a.rows.every(({ answer }, index) => b.rows[index]?.answer === answer)
  );
}

function toPage({ nameStrip, page, rows, sheet, variant, written }: SheetReading): PageRead {
  return {
    both: new Set(),
    choices: new Map(rows.map(({ answer, number }) => [number, answer])),
    nameStrip,
    page,
    pictures: new Map(written.map(({ number, picture }) => [number, picture])),
    sheet,
    variant,
  };
}

/** The clearest of several frames, with every row they don't agree on left to a person. */
function settle(readings: readonly SheetReading[]): { doubts: Doubt[]; read: PageRead } | null {
  const [best] = readings.toSorted((a, b) => countDoubts(a) - countDoubts(b));

  if (!best) {
    return null;
  }

  const isDisputed = (row: Row, index: number) =>
    row.isDoubtful ||
    readings.some(({ rows }) => {
      const other = rows[index];
      return other && !other.isDoubtful && other.answer !== row.answer;
    });

  return {
    doubts: best.rows.flatMap((row, index) =>
      isDisputed(row, index)
        ? [{ marks: row.bubbles.map(({ darkness }) => darkness), number: row.number }]
        : [],
    ),
    read: toPage(best),
  };
}

/**
 * One more frame of the sheet in front of the camera. It's settled as soon as two frames agree on every
 * row, or by a person once a few don't. Another sheet, or another page, starts over.
 */
export function addFrame(
  look: Look | null,
  reading: SheetReading,
): { look: Look | null; settled: ReturnType<typeof settle> } {
  const key = toKey(reading);
  const before = look?.key === key ? look.readings : [];

  if (before.some((other) => saysTheSame(other, reading))) {
    return { look: null, settled: { doubts: [], read: toPage(reading) } };
  }

  const readings = [...before, reading];

  return readings.length < FRAMES_TO_SETTLE
    ? { look: { key, readings }, settled: null }
    : { look: null, settled: settle(readings) };
}

/** A page from a scanner holds still, so its one picture is all there is to go by. */
export function settleStill(reading: SheetReading): ReturnType<typeof settle> {
  return settle([reading]);
}

/** Nobody touched it: a spare, the sheet of someone who wasn't there, or a test handed in blank. */
export function isUntouched({
  doubts,
  read,
}: {
  doubts: readonly Doubt[];
  read: PageRead;
}): boolean {
  return (
    doubts.length === 0 &&
    read.both.size === 0 &&
    [...read.choices.values(), ...read.pictures.values()].every((one) => one === null)
  );
}

/** What a person says a row is: one of its choices, none, or two of them. */
export type RowAnswer = number | "both" | null;

export function answerDoubt({
  answer,
  number,
  read,
}: {
  answer: RowAnswer;
  number: number;
  read: PageRead;
}): PageRead {
  return answer === "both"
    ? {
        ...read,
        both: new Set(read.both).add(number),
        choices: new Map(read.choices).set(number, null),
      }
    : { ...read, choices: new Map(read.choices).set(number, answer) };
}
