import { type LearnerWord } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { hashSeed } from "@zoonk/utils/seeded-random";

/** How a screen asks for its line. The last three only recognize it. */
export type LineForm = "blank" | "build" | "choose" | "hear" | "reply" | "say" | "write";

export type ReturningLine = {
  form: LineForm;
  size: number;
  stepId: string;
  /** Its words alone, so two screens that only punctuate it differently ask one line. */
  text: string;
  wordIds: ReadonlySet<string>;
};

export type ReturningWord = Pick<
  LearnerWord,
  "dueOn" | "id" | "learnedAt" | "recalledOn" | "stage" | "text"
>;

const EASY_SIZE = 6;
const MAX_UNSCHEDULED = 3;

const EASIER_FIRST = ["build", "reply", "say", "write", "hear", "blank", "choose"] as const;
const HARDER_FIRST = ["say", "write", "reply", "build", "hear", "blank", "choose"] as const;

const RECOGNIZES = new Set<LineForm>(["blank", "choose", "hear"]);

export function recognizesLine(form: LineForm): boolean {
  return RECOGNIZES.has(form);
}

function time(day: Date | null): number {
  return day?.getTime() ?? 0;
}

function wasTaughtOn(today: Date, { dueOn, recalledOn }: ReturningWord): boolean {
  return !recalledOn && time(dueOn) > today.getTime() + MS_PER_DAY - 1;
}

/** Words of the lessons finished today, the last lesson's first, which nothing brings back before tomorrow. */
export function orderWordsTaughtToday<TWord extends ReturningWord>({
  today,
  words,
}: {
  today: Date;
  words: readonly TWord[];
}): TWord[] {
  return words
    .filter((word) => wasTaughtOn(today, word))
    .toSorted((a, b) => time(b.learnedAt) - time(a.learnedAt));
}

/**
 * Due words in the order they come back: first returns, the newest first, so it opens on a likely
 * win; then the ones missed; then the most overdue.
 */
export function orderDueWords<TWord extends ReturningWord>({
  today,
  words,
}: {
  today: Date;
  words: readonly TWord[];
}): TWord[] {
  const due = words.filter((word) => word.dueOn && word.dueOn <= today);
  const first = due.filter((word) => !word.recalledOn);
  const missed = due.filter((word) => word.recalledOn && word.stage === 0);
  const later = due.filter((word) => word.recalledOn && word.stage > 0);
  const oldestFirst = (a: TWord, b: TWord) => time(a.dueOn) - time(b.dueOn);

  return [
    ...first.toSorted((a, b) => time(b.dueOn) - time(a.dueOn)),
    ...missed.toSorted(oldestFirst),
    ...later.toSorted(oldestFirst),
  ];
}

/**
 * Every word a Review may ask, learned before today: the due ones, a few learned before words had
 * a schedule, then the ones closest to coming back, today's own answers last.
 */
export function orderReviewWords<TWord extends ReturningWord>({
  today,
  words,
}: {
  today: Date;
  words: readonly TWord[];
}): TWord[] {
  const due = orderDueWords({ today, words });

  const unscheduled = words
    .filter((word) => !word.dueOn)
    .toSorted((a, b) => time(a.learnedAt) - time(b.learnedAt));

  const ahead = words
    .filter((word) => word.dueOn && word.dueOn > today && !wasTaughtOn(today, word))
    .toSorted(
      (a, b) =>
        Number(time(a.recalledOn) === today.getTime()) -
          Number(time(b.recalledOn) === today.getTime()) || time(a.dueOn) - time(b.dueOn),
    );

  return [...due, ...unscheduled, ...ahead];
}

type Picked = { line: ReturningLine; word: ReturningWord };

function rankLine({
  line,
  picked,
  seed,
  wanted,
  word,
}: {
  line: ReturningLine;
  picked: readonly Picked[];
  seed: string;
  wanted: ReadonlySet<string>;
  word: ReturningWord;
}): number[] {
  const forms: readonly LineForm[] = word.stage === 0 ? EASIER_FIRST : HARDER_FIRST;
  const asked = new Set(picked.flatMap((pick) => [...pick.line.wordIds]));

  return [
    Number(recognizesLine(line.form)),
    Number(line.size > EASY_SIZE),
    forms.indexOf(line.form),
    -[...line.wordIds].filter((id) => wanted.has(id) && !asked.has(id)).length,
    [...line.wordIds].filter((id) => asked.has(id)).length,
    line.size,
    hashSeed(`${seed}:${line.stepId}`),
  ];
}

function compareRanks(a: readonly number[], b: readonly number[]): number {
  return (
    a.map((value, index) => value - (b[index] ?? 0)).find((difference) => difference !== 0) ?? 0
  );
}

/**
 * The screens that bring words back, for the words in order. A line comes once, and a kind of
 * screen never twice in a row. A word only recognized is one no screen has the learner make.
 * Past a few, words learned before they had a schedule only fill what nothing else can, the
 * newest first, so whoever learned theirs back then still gets a Review.
 */
export function pickReturningLines({
  count,
  lines,
  seed,
  timesEach = 1,
  words,
}: {
  count: number;
  lines: readonly ReturningLine[];
  seed: string;
  /**
   * How many screens may bring a word back, each in another form. Another word's line can hold it
   * too.
   */
  timesEach?: number;
  words: readonly ReturningWord[];
}): ReturningLine[] {
  const made = new Set(
    lines.filter((line) => !recognizesLine(line.form)).flatMap((line) => [...line.wordIds]),
  );

  const wanted = new Set(words.map((word) => word.id));
  const picked: Picked[] = [];

  const listForms = (wordId: string) =>
    picked.filter(({ line }) => line.wordIds.has(wordId)).map(({ line }) => line.form);

  const findLine = (word: ReturningWord): ReturningLine | undefined => {
    const forms = listForms(word.id);

    if (forms.length >= timesEach) {
      return undefined;
    }

    return lines
      .filter(
        (line) =>
          line.wordIds.has(word.id) &&
          !(recognizesLine(line.form) && made.has(word.id)) &&
          line.form !== picked.at(-1)?.line.form &&
          !forms.includes(line.form) &&
          picked.every((pick) => pick.line.text !== line.text && pick.line.stepId !== line.stepId),
      )
      .map((line) => ({ line, rank: rankLine({ line, picked, seed, wanted, word }) }))
      .toSorted((a, b) => compareRanks(a.rank, b.rank))[0]?.line;
  };

  const findAmong = (candidates: readonly ReturningWord[]): Picked | undefined => {
    for (const word of candidates) {
      const line = findLine(word);

      if (line) {
        return { line, word };
      }
    }

    return undefined;
  };

  const newestUnscheduled = words.filter((word) => !word.dueOn).toReversed();

  const findNext = (): Picked | undefined => {
    const unscheduled = picked.filter((pick) => !pick.word.dueOn).length;

    const open = words
      .filter((word) => word.dueOn !== null || unscheduled < MAX_UNSCHEDULED)
      .toSorted((a, b) => listForms(a.id).length - listForms(b.id).length);

    return findAmong(open) ?? findAmong(newestUnscheduled);
  };

  while (picked.length < count) {
    const next = findNext();

    if (!next) {
      break;
    }

    picked.push(next);
  }

  return picked.map((pick) => pick.line);
}
