import { type StepKind } from "@zoonk/db";
import { countWords } from "@zoonk/utils/string";
import { z } from "zod";
import { getStepLine } from "../../lesson-player/_utils/step-line";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type SpokenWordResult } from "../../library/language/spoken-answer-match";
import { createWordFinder } from "./find-words";

/** A longer text to write asks for ideas, so a word missing from it wasn't forgotten. */
export function isLineToWrite(text: string): boolean {
  return countWords(text) <= MAX_WRITTEN_WORDS;
}

const MAX_WRITTEN_WORDS = 8;

/**
 * A line the learner came up with without seeing or hearing it, in the script its lesson stores.
 * `made` is each reading of what they gave, empty when they looked at the line.
 */
export const lineRecallSchema = z.object({
  asked: z.string(),
  isRight: z.boolean(),
  language: z.string(),
  made: z.array(z.string()),
});

export type LineRecall = z.infer<typeof lineRecallSchema>;

/**
 * Each learned word the answer says something about, judged by itself. A right answer that words it
 * another way says nothing about the word it left out.
 */
export function judgeWords<TWord extends { text: string }>({
  recall: { asked, isRight, language, made },
  words,
}: {
  recall: LineRecall;
  words: readonly TWord[];
}): { isRight: boolean; word: TWord }[] {
  const find = createWordFinder({ language, words });
  const wanted = new Set(find(asked));
  const given = new Set(made.flatMap((line) => find(line)));

  return [
    ...[...given]
      .filter((word) => isRight || wanted.has(word))
      .map((word) => ({ isRight: true, word })),
    ...[...wanted]
      .filter((word) => !isRight && !given.has(word))
      .map((word) => ({ isRight: false, word })),
  ];
}

/**
 * What a recording recalled: nothing without `usedHelp`, which only one of a covered line has. A
 * right one that said another line than the one asked recalled only the words it said.
 */
export function toSpokenRecall({
  grade: { isCorrect, transcript, words },
  language,
  line,
  usedHelp,
}: {
  grade: { isCorrect: boolean; transcript: string; words: readonly SpokenWordResult[] };
  language: string;
  line: string;
  usedHelp?: boolean;
}): LineRecall | undefined {
  if (usedHelp === undefined) {
    return undefined;
  }

  if (usedHelp) {
    return { asked: line, isRight: false, language, made: [] };
  }

  const heard = words.filter((word) => word.status === "correct").map((word) => word.text);

  return {
    asked: line,
    isRight: isCorrect,
    language,
    made: isCorrect && heard.length === words.length ? [line] : [transcript, heard.join(" ")],
  };
}

const MADE_LINES = new Set<StepKind>(["reading", "reply", "spokenAnswer", "typedAnswer"]);

/** The line a screen has the learner come up with. Null for one that only has them recognize it. */
function getAskedLine(step: PlayableLibraryStep): string | null {
  const line = MADE_LINES.has(step.kind) ? getStepLine(step) : null;
  return step.kind === "typedAnswer" && line && !isLineToWrite(line) ? "" : line;
}

function readMadeLine(answer: GivenAnswer): string[] | null {
  if ("dontKnow" in answer) {
    return [];
  }

  if (answer.kind === "reading" || answer.kind === "reply") {
    return [answer.arrangedWords.join(" ")];
  }

  return answer.kind === "typedAnswer" ? [answer.text] : null;
}

/** `dontKnow`: the learner asked to see the line instead. */
export type GivenAnswer = LessonStepAnswer | { dontKnow: true };

/**
 * What an answer the learner built, sent or typed recalled. Null for one that only recognized a
 * line, such as a choice or a meaning put together from what was heard. `looked`: they saw a hint
 * first, which on a covered line is the line itself.
 */
export function toLineRecall({
  answer,
  isCorrect,
  language,
  looked = false,
  spelling,
  step,
}: {
  answer: GivenAnswer;
  isCorrect: boolean;
  language: string | null;
  looked?: boolean;
  /** How a right answer with a typo is written. */
  spelling?: string | null;
  step: PlayableLibraryStep;
}): LineRecall | null {
  const asked = getAskedLine(step);
  const made = readMadeLine(answer);

  if (!language || asked === null || !made) {
    return null;
  }

  return looked && step.kind === "spokenAnswer"
    ? { asked, isRight: false, language, made: [] }
    : { asked, isRight: isCorrect, language, made: spelling ? [...made, spelling] : made };
}
