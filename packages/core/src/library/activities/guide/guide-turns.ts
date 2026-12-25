import { withoutBold } from "@zoonk/utils/bold-parts";
import { countDecimalPlaces, isRoundedAnswer } from "@zoonk/utils/rounded-answer";
import { type ActivityAnswer } from "../activity-answer-schema";
import { type ActivityTolerance } from "../activity-schemas";
import {
  type ActivityContentFor,
  type ActivityStepContent,
  type ActivityTemplateId,
  getActivityTemplate,
} from "../activity-templates";
import { roundToPlaces } from "../control-reading";
import { toleranceDistance } from "../templates/_utils/pattern-checks";
import {
  type GuideBlock,
  type GuideMove,
  type GuideOption,
  type GuidePartState,
  type GuideTurn,
} from "./guide-contract";
import { type GuideWords } from "./words/guide-words-type";

export type GuideInput<TId extends ActivityTemplateId> = {
  content: ActivityContentFor<TId>;
  /** A number as the lesson's language writes it, with its unit. */
  format: (value: number, unit?: string) => string;
  language: string;
  /** One sitting's order for what a turn offers. `key` tells its turns apart. */
  order: <T>(items: readonly T[], key: string) => T[];
  words: GuideWords;
};

/** A practice's turns after the first screen, which tells its story. None when the tool has no steps to give. */
export type GuideBuilder<TId extends ActivityTemplateId> = (input: GuideInput<TId>) => {
  /** What the first screen draws once its button is pressed, when that's Run or Listen. */
  after?: GuideBlock[];
  /** Drawn on the first screen, under the story's opening. */
  opening?: GuideBlock[];
  /** What the first screen's button does, when the drawing has a sound or a program to run. */
  press?: Extract<GuideMove, { kind: "look" }>["press"];
  turns: GuideTurn[];
};

export const LOOK = { after: null, kind: "look", press: "continue" } as const;

export function look(id: string, tell: string | null, scene: GuideBlock[]): GuideTurn {
  return { ask: null, id, move: LOOK, scene, tell };
}

type Offered = Omit<GuideOption, "isCorrect" | "line" | "scene"> & Partial<GuideOption>;

function complete(options: readonly Offered[]): GuideOption[] {
  return options.map((option) => ({ isCorrect: false, line: null, scene: null, ...option }));
}

export function pick(options: readonly Offered[], isCode = false): GuideMove {
  return { isCode, kind: "pick", options: complete(options) };
}

/** Pressing parts of the drawing. `elsewhere` is said about a part that isn't one of `places`. */
export function tap(places: readonly Offered[], elsewhere: string, need = 1): GuideMove {
  return { elsewhere, kind: "tap", need, places: complete(places) };
}

/** The right one among a few others, in this sitting's order. */
export function offer<T extends { id: string }>(
  right: T,
  others: readonly T[],
  { count = 2, order }: { count?: number; order: GuideInput<ActivityTemplateId>["order"] },
): T[] {
  return order(
    [right, ...order(others, `others:${right.id}`).slice(0, count)],
    `offer:${right.id}`,
  );
}

type Tool = Extract<GuideBlock, { kind: "tool" }>;

/** The template's own drawing, as the activity has it unless the turn changes something. */
export function tool({
  work = {},
  ...state
}: Partial<Omit<Tool, "kind" | "work">> & { work?: Record<string, unknown> } = {}): Tool {
  return {
    answer: null,
    explores: false,
    fields: null,
    kind: "tool",
    work: Object.fromEntries(
      Object.entries(work).map(([key, value]) => [key, JSON.stringify(value)]),
    ),
    ...state,
  };
}

export function inputs(values: Readonly<Record<string, number>>): ActivityAnswer {
  return {
    inputs: Object.entries(values).map(([name, value]) => ({ name, value })),
    kind: "inputs",
  };
}

/** The whole tool to play with, nothing asked. */
export function freeTool(ask: string, scene = [tool({ explores: true })]): GuideTurn {
  return { ask, id: "free", move: { hasGoal: false, kind: "tool" }, scene, tell: null };
}

const EXACT: ActivityTolerance = { kind: "absolute", value: 0 };

/** A typed number that counts: near enough to the answer, or the answer rounded. */
export function numberNear(
  value: number,
  tolerances: readonly (ActivityTolerance | undefined)[] = [],
): Extract<GuideMove, { kind: "type" }>["accepts"] {
  const places = Array.from({ length: countDecimalPlaces(value) }, (_, count) => count);
  const roundings = new Set(places.map((count) => roundToPlaces(value, count)));

  return {
    also: [...roundings].filter((rounded) => isRoundedAnswer({ expected: value, value: rounded })),
    value,
    within: Math.max(
      ...[EXACT, ...tolerances].map((item = EXACT) => toleranceDistance(value, item)),
    ),
  };
}

/**
 * The activity's own question on a screen of its own, or its closing line when it asks none.
 * `after` is what the drawing shows once a typed answer is right.
 */
export function finish(
  content: ActivityStepContent,
  scene: GuideBlock[],
  after: GuideBlock[] | null = null,
): GuideTurn {
  const { check } = content;

  if (check.kind === "choice") {
    const options = check.options.map(({ id, isCorrect, reason, text }) => ({
      id,
      isCorrect,
      line: reason,
      text,
    }));

    return { ask: check.question, id: "check", move: pick(options), scene, tell: null };
  }

  if (check.kind !== "numeric") {
    return look("ending", check.explanation, scene);
  }

  return {
    ask: check.question,
    id: "check",
    move: {
      accepts: numberNear(check.answer, [
        check.tolerance,
        getActivityTemplate(content.template)?.minTolerance,
      ]),
      after,
      kind: "type",
      label: check.question,
      line: check.explanation,
      miss: null,
      unit: check.unit ?? null,
    },
    scene,
    tell: null,
  };
}

/** Where a text first says these words, whole. Japanese and Chinese run theirs together. */
function findWords(text: string, words: string) {
  const whole = String.raw`(?<![\p{L}\p{N}])${RegExp.escape(words)}(?![\p{L}\p{N}])`;
  const start = new RegExp(whole, "u").exec(text)?.index ?? text.indexOf(words);
  return start === -1 ? null : { end: start + words.length, start };
}

type Lit = { id: string; state: GuidePartState; words: string | undefined };

/** A line never starts with the mark that French sets apart from its word ("la porte ?"). */
function keepMarksTogether(text: string): string {
  return text.replaceAll(/ (?=[?!:;»])/gu, "\u00A0");
}

/** A text with some of its words marked, without the marks that would style it. */
export function passage(
  source: { author?: string | null; text: string; title?: string | null },
  lit: readonly Lit[] = [],
): GuideBlock {
  const { author = null, title = null } = source;
  const text = keepMarksTogether(withoutBold(source.text));

  const marks = lit.flatMap(({ id, state, words }) => {
    const place = words ? findWords(text, keepMarksTogether(withoutBold(words))) : null;
    return place ? [{ ...place, id, state }] : [];
  });

  return {
    author,
    kind: "passage",
    marks: marks.filter(
      (mark, index) =>
        !marks.slice(0, index).some((other) => mark.start < other.end && other.start < mark.end),
    ),
    text,
    title,
  };
}

type Rows = Extract<GuideBlock, { kind: "rows" }>;
type Row = Rows["rows"][number];

export function row(
  id: string,
  text: string | null,
  state: GuidePartState,
  extra: Partial<Row> = {},
): Row {
  return { icon: null, id, note: null, state, text, ...extra };
}

export function rows(join: Rows["join"], items: Row[]): GuideBlock {
  return { join, kind: "rows", rows: items };
}

type Table = Extract<GuideBlock, { kind: "table" }>;
type Cell = Table["rows"][number][number];

export function cell(
  id: string,
  text: string | null,
  state: GuidePartState = "plain",
  isNumber = false,
): Cell {
  return { id, isNumber, state, text };
}

/** One cell of a table, lit while a turn asks for it and settled once its answer is in. */
export function askedCell({
  id,
  isAsked,
  isNumber = false,
  text,
}: {
  id: string;
  isAsked: boolean;
  isNumber?: boolean;
  text: string | null;
}): Cell {
  const lit = text === null ? "now" : "done";
  return cell(id, text, isAsked ? lit : "plain", isNumber);
}

/** A small table that isn't code. The first column can name its rows. */
export function table(
  columns: readonly string[],
  cells: Cell[][],
  title: string | null = null,
): GuideBlock {
  return {
    columns: columns.map((text, index) => ({ id: `column:${index}`, state: "plain", text })),
    id: "table",
    isCode: false,
    kind: "table",
    rows: cells,
    state: "plain",
    title,
  };
}
