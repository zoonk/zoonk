import { normalizeIdentityText } from "@zoonk/utils/identity-key";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type LessonMap } from "../lesson-writer/written-lesson-schema";
import kindRules from "./lesson-kinds.prompt.md";

type SecondTakeWrongAnswer = { question: string; answer: string; reason: string };

/** What a second explanation of a skill needs, Library content only. */
type SecondTakeInput = {
  /** The cases, numbers and questions the first lesson used. */
  examples: readonly string[];
  /** What the first lesson was made from, when it was taught on a drawing. */
  facts: readonly string[];
  /** Null while the first lesson isn't written. */
  firstLessonMap: LessonMap | null;
  /** What its questions already expect somebody to get wrong. */
  wrongAnswers: readonly SecondTakeWrongAnswer[];
};

type DeepeningInput = {
  anchor: {
    canDo?: string;
    description: string;
    examples: readonly string[];
    ideas: readonly string[];
    title: string;
  };
  objective: string;
};

export type LessonKindParams = {
  deepening?: DeepeningInput;
  quick?: boolean;
  /** The skill taught again another way, for learners who keep missing it after its lesson. */
  secondTake?: SecondTakeInput;
};

export const LESSON_KIND_RULES = `\n${kindRules.trimEnd()}`;

export function getLessonKindVariants({ deepening, quick, secondTake }: LessonKindParams) {
  return { deepening: Boolean(deepening), quick: Boolean(quick), secondTake: Boolean(secondTake) };
}

export function formatList(items: readonly string[]): string {
  return items.length === 0 ? "none" : items.map((item) => `\n- ${item}`).join("");
}

function formatSecondTake({ examples, facts, firstLessonMap, wrongAnswers }: SecondTakeInput) {
  const ideas = (firstLessonMap?.ideas ?? []).map(({ label, text }) =>
    label ? `${label}: ${text}` : text,
  );

  const answers = wrongAnswers.map(
    ({ answer, question, reason }) =>
      `Question: ${question}\n  Wrong answer: ${answer}\n  Why it's wrong: ${reason}`,
  );

  return `
FIRST_LESSON:
Ideas: ${formatList(ideas)}
Examples: ${formatList(examples)}
Facts: ${formatList(facts)}
WRONG_ANSWERS: ${formatList(answers)}
`;
}

/** Empty for an ordinary lesson, and for a quick one, which has nothing more to read. */
export function formatLessonKind({ deepening, secondTake }: LessonKindParams): string {
  return [
    secondTake ? formatSecondTake(secondTake) : "",
    deepening
      ? `\n${formatUntrustedInput({ ALREADY_TAUGHT: JSON.stringify(deepening.anchor), OBJECTIVE: deepening.objective })}\n`
      : "",
  ].join("");
}

/** Only an ordinary lesson is ever split, so one of these that came back in two keeps the first. */
export function keepKindSize<T>(
  { deepening, quick, secondTake }: LessonKindParams,
  lessons: readonly T[],
): T[] {
  return deepening || quick || secondTake ? lessons.slice(0, 1) : [...lessons];
}

/** A follow-up named like the lesson it follows can't be told apart from it. */
export function getKindTitleProblem(
  { deepening }: LessonKindParams,
  [lesson]: readonly { title: string }[],
): string | null {
  return deepening &&
    lesson &&
    normalizeIdentityText(deepening.anchor.title) === normalizeIdentityText(lesson.title)
    ? "The follow-up lesson needs a title distinct from its anchor."
    : null;
}
