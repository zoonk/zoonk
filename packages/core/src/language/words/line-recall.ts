import { NO_SPACE_SCRIPT, countWords } from "@zoonk/utils/string";
import { z } from "zod";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type SpokenWordResult } from "../../library/language/spoken-answer-match";

/** A longer text to write asks for ideas, so a word missing from it wasn't forgotten. */
const MAX_LINE_WORDS = 8;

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

/** A line's words in a row, with a space at each end so a match starts and ends on whole words. */
function toLineKey({ language, text }: { language: string; text: string }): string {
  const words = text
    .normalize("NFC")
    .toLocaleLowerCase(language)
    .match(/[\p{L}\p{M}\p{N}]+/gu);

  return ` ${(words ?? []).join(" ")} `;
}

/** Finds which learned words and phrases a line holds, whole and in the form they were taught. */
export function createWordFinder<TWord extends { text: string }>({
  language,
  words,
}: {
  language: string;
  words: readonly TWord[];
}): (line: string) => TWord[] {
  const keyed = words
    .map((word) => ({
      key: toLineKey({ language, text: word.text }),
      unspaced: NO_SPACE_SCRIPT.test(word.text),
      word,
    }))
    .filter(({ key }) => key.trim());

  return (line) => {
    const key = toLineKey({ language, text: line });
    const unspacedKey = key.replaceAll(" ", "");

    return keyed.flatMap(({ key: wanted, unspaced, word }) => {
      const found = unspaced
        ? unspacedKey.includes(wanted.replaceAll(" ", ""))
        : key.includes(wanted);

      return found ? [word] : [];
    });
  };
}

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

export function toSpokenRecall({
  grade: { isCorrect, transcript, words },
  language,
  line,
  looked,
}: {
  grade: { isCorrect: boolean; transcript: string; words: readonly SpokenWordResult[] };
  language: string;
  line: string;
  /** The learner uncovered the line before saying it. */
  looked: boolean;
}): LineRecall {
  if (looked) {
    return { asked: line, isRight: false, language, made: [] };
  }

  const heard = words.filter((word) => word.status === "correct").map((word) => word.text);

  return {
    asked: line,
    isRight: isCorrect,
    language,
    made: isCorrect ? [line] : [transcript, heard.join(" ")],
  };
}

function getLine(step: PlayableLibraryStep, answer: LessonStepAnswer): string | null {
  if (step.kind === "spokenAnswer") {
    return answer.kind === "reading" ? step.content.targetText : null;
  }

  return "exercise" in step ? (step.exercise.sentence?.sentence ?? null) : null;
}

/**
 * What an answer the learner built, sent or typed recalled. Null for one that only recognized a
 * line, such as a choice or a meaning put together from what was heard.
 */
export function toLineRecall({
  answer,
  isCorrect,
  language,
  spelling,
  step,
}: {
  answer: LessonStepAnswer;
  isCorrect: boolean;
  language: string | null;
  /** How a right answer with a typo is written. */
  spelling?: string | null;
  step: PlayableLibraryStep;
}): LineRecall | null {
  if (!language) {
    return null;
  }

  if (answer.kind === "typedAnswer" && step.kind === "typedAnswer") {
    const { sampleAnswer } = step.content;

    return {
      asked: countWords(sampleAnswer) <= MAX_LINE_WORDS ? sampleAnswer : "",
      isRight: isCorrect,
      language,
      made: [answer.text, ...(spelling ? [spelling] : [])],
    };
  }

  const line = getLine(step, answer);

  return line && (answer.kind === "reading" || answer.kind === "reply")
    ? { asked: line, isRight: isCorrect, language, made: [answer.arrangedWords.join(" ")] }
    : null;
}
