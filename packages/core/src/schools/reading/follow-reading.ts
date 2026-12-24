import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { isSameSpokenWord } from "../../library/language/_utils/english-contractions";

/** How far back someone goes to say a word again, or to start a line over. */
const WORDS_BACK = 6;
/** How far ahead a piece may land, past what was heard in it: a line skipped, and no more. */
const WORDS_AHEAD = 10;

/** A word left out is likelier than one that isn't in the text, so the next right one is still found. */
const SKIPPED_COST = 0.8;
const EXTRA_COST = 0.9;
const MISREAD_COST = 1;

const WORD = /\S*[\p{L}\p{N}]\S*/gu;

export type TextWord = { end: number; start: number; text: string };

/** The words of a text as a child sees them, each with where it is. */
export function listTextWords(text: string): TextWord[] {
  return Array.from(text.matchAll(WORD), ({ 0: word, index }) => ({
    end: index + word.length,
    start: index,
    text: word,
  }));
}

function toSpoken({ language, words }: { language: string; words: readonly string[] }): string[] {
  const base = getBaseLanguage(language);
  return words.map((word) => normalizeTypedAnswer(word, base).replaceAll(" ", ""));
}

type Read = { at: number; missed: number[] };
type Move = "extra" | "misread" | "right" | "skipped";
type Cell = { cost: number; from: Move | null };

const START: Cell = { cost: 0, from: null };

function cheapest(cells: readonly Cell[]): Cell {
  return cells.reduce((best, cell) => (cell.cost < best.cost ? cell : best));
}

/** Lines up what was heard with a stretch of the text it may start and end anywhere in. */
function lineUp({ heard, text }: { heard: readonly string[]; text: readonly string[] }): Cell[][] {
  // Starting later in the stretch is free: it only begins earlier in case they went back.
  const table: Cell[][] = Array.from({ length: text.length + 1 }, () => [START]);

  for (let column = 1; column <= heard.length; column += 1) {
    for (let row = 0; row <= text.length; row += 1) {
      const cells = table[row];
      const left = cells?.[column - 1]?.cost ?? 0;
      const options: Cell[] = [{ cost: left + EXTRA_COST, from: "extra" }];

      if (row > 0) {
        const above = table[row - 1]?.[column]?.cost ?? 0;
        const corner = table[row - 1]?.[column - 1]?.cost ?? 0;
        const isRight = isSameSpokenWord(text[row - 1] ?? "", heard[column - 1] ?? "");

        options.unshift(
          { cost: corner + (isRight ? 0 : MISREAD_COST), from: isRight ? "right" : "misread" },
          { cost: above + SKIPPED_COST, from: "skipped" },
        );
      }

      cells?.push(cheapest(options));
    }
  }

  return table;
}

const STEP_BACK: Record<Move, readonly [row: number, column: number]> = {
  extra: [0, 1],
  misread: [1, 1],
  right: [1, 1],
  skipped: [1, 0],
};

/** What became of each word of the stretch, up to the last one read. */
function traceBack(table: Cell[][], columns: number): { read: Map<number, boolean>; to: number } {
  const costs = table.map((cells) => cells[columns]?.cost ?? Number.POSITIVE_INFINITY);
  let row = costs.indexOf(Math.min(...costs));
  let column = columns;
  const read = new Map<number, boolean>();
  let to = 0;

  while (column > 0) {
    const move = table[row]?.[column]?.from ?? "extra";

    if (move === "right") {
      to = Math.max(to, row);
      read.set(row - 1, true);
    } else if (move !== "extra") {
      read.set(row - 1, false);
    }

    const [rows, columnsBack] = STEP_BACK[move];
    row -= rows;
    column -= columnsBack;
  }

  return { read, to };
}

/**
 * Where a child is in the text after one more piece of their voice, and which words they haven't read right
 * so far. A word said again and right this time counts, as it does for a teacher with a pencil. Only words
 * heard as written move them on, so noise doesn't.
 */
export function followReading({
  at,
  heard,
  language,
  missed,
  words,
}: Read & { heard: string; language: string; words: readonly TextWord[] }): Read {
  const said = toSpoken({ language, words: heard.split(/\s+/u) }).filter(Boolean);
  const from = Math.max(0, at - WORDS_BACK);
  const stretch = words.slice(from, at + said.length + WORDS_AHEAD).map(({ text }) => text);

  if (said.length === 0 || stretch.length === 0) {
    return { at, missed };
  }

  const table = lineUp({ heard: said, text: toSpoken({ language, words: stretch }) });
  const { read, to } = traceBack(table, said.length);
  const next = Math.max(at, from + to);

  const stillMissed = missed.filter((index) => read.get(index - from) !== true);

  const newlyMissed = Array.from({ length: next - at }, (_, index) => at + index).filter(
    (index) => read.get(index - from) !== true,
  );

  return { at: next, missed: [...stillMissed, ...newlyMissed] };
}
