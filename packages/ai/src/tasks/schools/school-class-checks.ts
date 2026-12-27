import { type ContentStage, isChild } from "../_utils/stage";
import { CLASS_EXERCISES } from "./class-exercises";
import {
  type AtHome,
  type CheckQuestion,
  type ClassFigure,
  type ClassQuestions,
  type SchoolClass,
} from "./school-class-schema";

const CHECK_QUESTIONS = 5;
const MIN_OPTIONS = 2;
/** The letters go to D, and a child weighs three at most. */
const MAX_OPTIONS = { children: 3, older: 4 };
/** One sheet: 15 minutes of a child who writes slowly, or 20 of someone older. */
const EXERCISES = { children: { max: 5, min: 4 }, older: { max: 7, min: 6 } };
const MAX_STEPS = 5;
const MIN_STEPS = 4;
const MISTAKES = 2;
const MAX_GRID = { columns: 14, rows: 10 };
const MAX_STRIP_PARTS = 24;
const MAX_TABLE_COLUMNS = 5;
/** What one printed page holds, in two columns of small type. */
const MAX_PLAN_CHARACTERS = 4800;
/** About 250 words of Portuguese or English. What goes on the board is copied, not read. */
const MAX_STEP_CHARACTERS = 1500;
/** What a parent reads on a phone before they put it down. */
const MAX_HOME_WORDS = 40;
/** The same, in a language written without spaces. */
const MAX_HOME_CHARACTERS = 300;
/** Some languages say the same in half as many words again. */
const TRANSLATED_ROOM = 1.5;
const EM_DASH = "—";
const PAIR = 2;
/** So few of anything can be asked of any class: "2 students come to the board". */
const MOST_OF_ANY_CLASS = 4;
/** A number of people or of pairs, in the languages classes are written in most. Its reader sees the rest. */
const HEADCOUNT =
  /(?<![\p{N}.,/])(?<count>\p{N}+)\s+(?:pairs|students|pupils|children|duplas|alunos|estudantes|crianças|parejas|alumnos|estudiantes|niños)(?!\p{L})/giu;
/** Teams count things too, such as "6 groups of 2 counters", so only where a teacher makes them. */
const TEAMS =
  /(?<![\p{N}.,/])(?<count>\p{N}+)\s+(?:groups|teams|trios|grupos|equipes|equipos)(?!\p{L})/giu;

export type ClassProblem = {
  piece: "activity" | "check" | "home" | "plan" | "worksheet";
  problem: string;
};

function countKind(plan: SchoolClass, kind: SchoolClass["steps"][number]["kind"]): number {
  return plan.steps.filter((step) => step.kind === kind).length;
}

function getRoomSteps({ rooms }: SchoolClass): number[] {
  return [...rooms.projector, ...rooms.tablets].map(({ step }) => step);
}

function countCharacters(value: unknown): number {
  if (typeof value === "string") {
    return value.length;
  }

  return typeof value === "object" && value !== null
    ? Object.values(value).reduce<number>((sum, entry) => sum + countCharacters(entry), 0)
    : 0;
}

/** A plan that runs over is still a good class, so it goes back once and never stops one. */
export function findLongTexts({ rooms: _rooms, ...plan }: SchoolClass): string[] {
  const page = countCharacters(plan);

  const steps = countCharacters(plan.steps.map(({ do: does, say, watch }) => [does, say, watch]));

  return [
    page > MAX_PLAN_CHARACTERS &&
      `The plan has ${page} characters, and one printed page holds ${MAX_PLAN_CHARACTERS}. Take out what the teacher would do right without.`,
    steps > MAX_STEP_CHARACTERS &&
      `Every \`do\`, \`say\` and \`watch\` together have ${steps} characters, and a teacher reads ${MAX_STEP_CHARACTERS} in two minutes with the rest. Keep what they couldn't guess.`,
  ].filter((problem) => problem !== false);
}

/** The numbers of students, pairs or groups a text counts on, which are right for one class and wrong for the next. */
function findHeadcounts(text: string, patterns: readonly RegExp[]): string[] {
  return patterns.flatMap((pattern) =>
    [...text.matchAll(pattern)]
      .filter(({ groups }) => Number(groups?.count) > MOST_OF_ANY_CLASS)
      .map(([words]) => words),
  );
}

/** What makes a class right for one size only. What the teacher hands out and makes stops it. */
function findSizeProblems({ activity, bring }: SchoolClass): string[] {
  const { groupSize, groups } = activity;

  const counted = [groups, ...bring.map(({ thing }) => thing)].flatMap((text) =>
    findHeadcounts(text, [HEADCOUNT, TEAMS]),
  );

  const needsGroups = bring.some(({ who }) => who === "group");

  return [
    ...counted.map(
      (words) =>
        `"${words}" is right for one class only. Say what one student, pair or group needs or does, and never how many there are.`,
    ),
    ...(needsGroups && (groupSize === null || groupSize <= PAIR)
      ? ["`bring` has something for a `group`, and nobody works in groups of 3 or more."]
      : []),
    ...(groupSize !== null && groupSize < 1 ? ["`groupSize` is 1 or more, or null."] : []),
  ];
}

/** The same said in passing, which a teacher can read around: it goes back once and never stops a class. */
export function findSizeWords({ activity, steps }: SchoolClass): string[] {
  return [activity.prepare ?? "", ...activity.steps, ...steps.map((step) => step.do)]
    .flatMap((text) => findHeadcounts(text, [HEADCOUNT]))
    .map((words) => `"${words}" is right for one class only. Say it for a class of any size.`);
}

export function findClassProblems({
  minutes,
  plan,
}: {
  minutes: number;
  plan: SchoolClass;
}): ClassProblem[] {
  const total = plan.steps.reduce((sum, step) => sum + step.minutes, 0);
  const order = plan.steps.map(({ kind }) => kind);

  const problems = [
    total !== minutes && `The steps add up to ${total} minutes; the class has ${minutes}.`,
    (plan.steps.length < MIN_STEPS || plan.steps.length > MAX_STEPS) &&
      `The class has ${plan.steps.length} steps; it needs ${MIN_STEPS} or ${MAX_STEPS}.`,
    (["start", "activity", "check"] as const).some((kind) => countKind(plan, kind) !== 1) &&
      "The class needs exactly one start, one activity and one check.",
    order[0] !== "start" && "The first step must be the start.",
    order.at(-1) !== "check" && "The last step must be the quick check.",
    plan.mistakes.length !== MISTAKES && `The class names ${MISTAKES} mistakes, no more, no less.`,
    getRoomSteps(plan).some((step) => step < 1 || step > plan.steps.length) &&
      "A room changes a step the class doesn't have.",
    JSON.stringify(plan).includes(EM_DASH) && "The text has an em dash.",
  ].filter((problem) => problem !== false);

  return [...problems, ...findSizeProblems(plan)].map((problem) => ({
    piece: "plan" as const,
    problem,
  }));
}

export function findAtHomeProblems(
  { ask, do: does }: AtHome,
  { isTranslated = false }: { isTranslated?: boolean } = {},
): ClassProblem[] {
  const room = isTranslated ? TRANSLATED_ROOM : 1;
  const text = `${does} ${ask}`.trim();
  const words = text.split(/\s+/u).length;

  const problems = [
    (!does.trim() || !ask.trim()) && "`atHome` needs something to do and a question to ask.",
    (words > MAX_HOME_WORDS * room || text.length > MAX_HOME_CHARACTERS * room) &&
      `\`atHome\` has ${words} words; a parent reads ${MAX_HOME_WORDS * room} at most.`,
    /https?:|www\./u.test(text) && "`atHome` has a link.",
    text.includes(EM_DASH) && "`atHome` has an em dash.",
  ].filter((problem) => problem !== false);

  return problems.map((problem) => ({ piece: "home" as const, problem }));
}

function findFigureProblems(figure: ClassFigure | null): string[] {
  if (!figure) {
    return [];
  }

  switch (figure.kind) {
    case "bars":
      return figure.labels.length === figure.values.length && figure.values.length > 0
        ? []
        : ["The bar chart needs one value for each label."];
    case "grid": {
      const { columns, lines, marks, rows } = figure;

      const isOutside = ({ column, row }: { column: number; row: number }) =>
        column < 0 || row < 0 || column > columns || row > rows;

      return [
        ...(columns > MAX_GRID.columns || rows > MAX_GRID.rows || columns < 1 || rows < 1
          ? [
              `The grid is ${columns} by ${rows}; it can be ${MAX_GRID.columns} by ${MAX_GRID.rows}.`,
            ]
          : []),
        ...(lines.some(({ from, to }) => isOutside(from) || isOutside(to))
          ? ["A line leaves the grid."]
          : []),
        ...(marks.some(({ look, text }) => !look && !text) ? ["A mark has nothing in it."] : []),
        ...(marks.some((mark) => isOutside(mark) || mark.column >= columns || mark.row >= rows)
          ? ["A mark is outside the grid's squares, which count from 0."]
          : []),
      ];
    }
    case "strips":
      return figure.strips.some(
        ({ parts, shaded }) => parts < 1 || parts > MAX_STRIP_PARTS || shaded < 0 || shaded > parts,
      )
        ? ["A strip shades more parts than it has, or can't be cut that way."]
        : [];
    case "table":
      return figure.headers.length <= MAX_TABLE_COLUMNS &&
        figure.rows.every((row) => row.length === figure.headers.length)
        ? []
        : ["Every row of the table needs one cell for each header, at most 5."];
    default:
      return figure satisfies never;
  }
}

function findQuestionProblems({
  maxOptions,
  question: { figure, options },
}: {
  maxOptions: number;
  question: CheckQuestion;
}): string[] {
  const right = options.filter(({ isCorrect }) => isCorrect).length;
  const texts = new Set(options.map(({ text }) => text.trim().toLowerCase()));

  return [
    ...findFigureProblems(figure),
    ...(right === 1 ? [] : [`It has ${right} right answers; it needs 1.`]),
    ...(options.length >= MIN_OPTIONS && options.length <= maxOptions
      ? []
      : [`It has ${options.length} answers; it needs ${MIN_OPTIONS} to ${maxOptions}.`]),
    ...(texts.size === options.length ? [] : ["Two answers are the same."]),
  ];
}

function hasOneLetter({ check }: ClassQuestions): boolean {
  const letters = check.map(({ options }) => options.findIndex(({ isCorrect }) => isCorrect));
  return check.length > 1 && new Set(letters).size === 1;
}

/** The parts of the official text no question or exercise practices. */
function findUnaskedParts({
  partCount,
  questions,
}: {
  partCount: number;
  questions: ClassQuestions;
}): number[] {
  const asked = new Set(
    [...questions.check, ...questions.worksheet.exercises].flatMap(({ parts }) => parts),
  );

  return Array.from({ length: partCount }, (_, index) => index + 1).filter(
    (part) => !asked.has(part),
  );
}

/** Its order alone never stops a class: it goes back once, as one that's too long does. */
export function findLateParts({ worksheet: { exercises } }: ClassQuestions): string[] {
  const inClass = new Set(exercises.slice(0, CLASS_EXERCISES).flatMap(({ parts }) => parts));
  const later = exercises.slice(CLASS_EXERCISES).flatMap(({ parts }) => parts);
  const late = [...new Set(later)].filter((part) => !inClass.has(part)).toSorted((a, b) => a - b);

  return late.length > 0
    ? [
        `The class does the first ${CLASS_EXERCISES} exercises, and none of them practices part ${late.join(", ")}.`,
      ]
    : [];
}

export function findQuestionsProblems({
  partCount,
  questions,
  stage,
}: {
  partCount: number;
  questions: ClassQuestions;
  stage: ContentStage | null;
}): ClassProblem[] {
  const unasked = findUnaskedParts({ partCount, questions });
  const age = isChild(stage) ? "children" : "older";
  const { exercises } = questions.worksheet;
  const { max, min } = EXERCISES[age];

  const check = [
    questions.check.length !== CHECK_QUESTIONS &&
      `The quick check has ${questions.check.length} questions; it needs ${CHECK_QUESTIONS}.`,
    hasOneLetter(questions) && "The right answer is always the same letter.",
    ...questions.check.flatMap((question, index) =>
      findQuestionProblems({ maxOptions: MAX_OPTIONS[age], question }).map(
        (problem) => `Question ${index + 1}: ${problem}`,
      ),
    ),
  ].filter((problem) => problem !== false);

  const worksheet = [
    (exercises.length < min || exercises.length > max) &&
      `The worksheet has ${exercises.length} exercises; it needs ${min} or ${max}.`,
    unasked.length > 0 && `No question or exercise practices part ${unasked.join(", ")}.`,
    JSON.stringify(questions).includes(EM_DASH) && "The text has an em dash.",
    ...exercises.flatMap(({ figure, items }, index) =>
      [
        ...findFigureProblems(figure),
        ...(items.some(({ options }) => options.length === 1)
          ? ["An item has a single answer to tick; it needs two or more, or none."]
          : []),
      ].map((problem) => `Exercise ${index + 1}: ${problem}`),
    ),
  ].filter((problem) => problem !== false);

  return [
    ...check.map((problem) => ({ piece: "check" as const, problem })),
    ...worksheet.map((problem) => ({ piece: "worksheet" as const, problem })),
  ];
}
