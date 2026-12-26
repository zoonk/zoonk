import { type SheetReading } from "@/camera/sheets.worker";

type Row = SheetReading["rows"][number];

/** One page of a sheet, read. `null` on a row is a blank. */
export type PageRead = {
  choices: ReadonlyMap<number, number | null>;
  /** Where its student wrote their name, on a sheet printed with none. */
  nameStrip: string | null;
  page: number;
  /** What was written, by question. Null for a box left empty. */
  pictures: ReadonlyMap<number, string | null>;
  sheet: number;
  variant: string;
};

/** A row nobody could be sure of, with the piece of paper it's on. */
export type Doubt = { bubbles: number; number: number; piece: string };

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
    choices: new Map(rows.map(({ answer, number }) => [number, answer])),
    nameStrip,
    page,
    pictures: new Map(written.map(({ number, picture }) => [number, picture])),
    sheet,
    variant,
  };
}

/**
 * Which rows of a frame to cut out for a person to look at: one it isn't sure of, and one that says something else
 * than an earlier frame of the same page did. Whatever two frames end up disputing was cut out of the later one.
 */
export function findRowsToCut({
  before,
  rows,
}: {
  /** Earlier frames of the same page. */
  before: readonly Pick<Row, "answer" | "isDoubtful">[][];
  rows: readonly Pick<Row, "answer" | "isDoubtful">[];
}): Set<number> {
  return new Set(
    rows.flatMap(({ answer, isDoubtful }, index) => {
      const saysElse = before.some((frame) => {
        const other = frame[index];
        return other && !other.isDoubtful && other.answer !== answer;
      });

      return isDoubtful || saysElse ? [index] : [];
    }),
  );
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
        ? [
            {
              bubbles: row.bubbles.length,
              number: row.number,
              piece:
                row.piece ||
                (readings.find(({ rows }) => rows[index]?.piece)?.rows[index]?.piece ?? ""),
            },
          ]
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
    [...read.choices.values(), ...read.pictures.values()].every((one) => one === null)
  );
}

export function answerDoubt({
  choice,
  number,
  read,
}: {
  choice: number | null;
  number: number;
  read: PageRead;
}): PageRead {
  return { ...read, choices: new Map(read.choices).set(number, choice) };
}
