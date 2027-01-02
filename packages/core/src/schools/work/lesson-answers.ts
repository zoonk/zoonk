import "server-only";
import { type WorkAnswer } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { NOT_CHECKED, toCheckResult } from "../../lesson-player/_utils/check-results";
import { type LessonAnswerVerdict } from "../../lesson-player/_utils/grade-lesson-answer";
import { restoreAnswers } from "../../lesson-player/_utils/restore-run-answers";
import { getStepSampleAnswer } from "../../lesson-player/_utils/step-sample-answer";
import {
  type LessonStepAnswer,
  type LessonStepCheckResult,
  type LibraryLessonRun,
  lessonStepAnswerSchema,
} from "../../lesson-player/contract";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "../../lesson-player/playable-lesson";
import { openWords } from "./own-words";
import { readSavedAnswer } from "./saved-answer";
import { toJson } from "./to-json";

/** An answer to one screen, wherever it's kept: with a class's work, or sealed with a teacher's own training. */
export type LessonAnswerRow = Pick<
  WorkAnswer,
  "answer" | "answeredAt" | "id" | "questionKey" | "round" | "submissionId" | "verdict" | "words"
>;

/** Who reads what code can't judge. Nobody does in a lesson someone takes for themselves. */
export type ReadsNext = "nobody" | "teacher";

/** Splits what a student wrote from the rest of their answer, so only the words are sealed. */
export function splitWords({
  answer,
  step,
}: {
  answer: LessonStepAnswer;
  step: PlayableLibraryStep;
}): { given: JsonObject; words: string[] | null } {
  if (answer.kind === "typedAnswer" || answer.kind === "spokenAnswer") {
    return { given: { kind: answer.kind }, words: [answer.text] };
  }

  if (
    answer.kind === "activity" &&
    answer.answer.kind === "assignment" &&
    step.kind === "activity" &&
    step.content.template === "shortWriting"
  ) {
    const entries = Object.entries(answer.answer.pairs);

    return {
      given: { boxes: entries.map(([id]) => id), kind: "shortWriting" },
      words: entries.map(([, text]) => text),
    };
  }

  return { given: toJson(answer), words: null };
}

const boxesSchema = z.object({ boxes: z.array(z.string()), kind: z.literal("shortWriting") });

function joinWords({ given, words }: { given: unknown; words: string | null }) {
  if (words === null) {
    return lessonStepAnswerSchema.safeParse(given).data ?? null;
  }

  const texts = openWords(words);
  const boxes = boxesSchema.safeParse(given).data?.boxes;

  const pairs = boxes && Object.fromEntries(boxes.map((id, index) => [id, texts[index] ?? ""]));

  const answer = pairs
    ? { answer: { kind: "assignment", pairs }, kind: "activity" }
    : { ...(isJsonObject(given) && given), text: texts[0] };

  return lessonStepAnswerSchema.safeParse(answer).data ?? null;
}

export function readLessonAnswer(row: Pick<WorkAnswer, "answer" | "words">) {
  const saved = readSavedAnswer(row.answer);
  return { answer: joinWords({ given: saved.given, words: row.words }), score: saved.score };
}

/** What code can't judge. The lesson's own answer shows at once, so nobody waits to learn. */
export function toWaitingResult({
  answerText,
  readsNext,
  step,
}: {
  answerText: string | null;
  readsNext: ReadsNext;
  step: PlayableLibraryStep | undefined;
}): LessonStepCheckResult & { answerText: string | null } {
  const correctAnswer = step ? getStepSampleAnswer(step) : null;
  const verdict: LessonAnswerVerdict = { ...NOT_CHECKED, answerText, correctAnswer };
  const result = toCheckResult({ savedMistake: false, verdict });

  return readsNext === "teacher"
    ? { ...result, answerText, waitsForTeacher: true }
    : { ...result, answerText: null };
}

function toRestoredWaiting({
  readsNext,
  row,
  steps,
}: {
  readsNext: ReadsNext;
  row: LessonAnswerRow;
  steps: readonly PlayableLibraryStep[];
}): LibraryLessonRun["answers"][number] {
  const { answer } = readLessonAnswer(row);
  const { picked } = readSavedAnswer(row.answer);
  const answerText = answer && "text" in answer ? answer.text : picked;

  return {
    answer,
    answeredAt: row.answeredAt.toISOString(),
    isCorrect: false,
    result: toWaitingResult({
      answerText,
      readsNext,
      step: steps.find((step) => step.id === row.questionKey),
    }),
    stepId: row.questionKey,
  };
}

/** A line heard as wrong that they said was right: done, and it counts neither way. */
function toRestoredDispute(row: LessonAnswerRow): LibraryLessonRun["answers"] {
  const { answer } = readLessonAnswer(row);

  return answer?.kind === "spokenAnswer"
    ? [
        {
          answer: null,
          answeredAt: row.answeredAt.toISOString(),
          isCorrect: false,
          result: {
            ...toCheckResult({ savedMistake: false, verdict: NOT_CHECKED }),
            answerText: answer.text,
            disputed: true,
          },
          stepId: row.questionKey,
        },
      ]
    : [];
}

function byArrival(a: LessonAnswerRow, b: LessonAnswerRow) {
  return a.answeredAt.getTime() - b.answeredAt.getTime();
}

/** What a second go at a practice replaces on screen: the screen's first answer, whose verdict stands. */
function findOriginal(
  rows: readonly LessonAnswerRow[],
  row: LessonAnswerRow,
): LessonAnswerRow | null {
  const original = rows.find((other) => other.questionKey === row.questionKey);
  return original && original.id !== row.id ? original : null;
}

export function isScored({ verdict }: Pick<WorkAnswer, "verdict">): boolean {
  return verdict === "right" || verdict === "wrong";
}

/** A try's answers as the shared player reads a lesson it resumes. `lesson` holds its answers. */
export async function restoreWorkAnswers({
  answers,
  lesson,
  readsNext,
}: {
  answers: readonly LessonAnswerRow[];
  lesson: PlayableLibraryLesson;
  readsNext: ReadsNext;
}): Promise<LibraryLessonRun["answers"]> {
  const rows = answers.toSorted(byArrival);

  const restored = await restoreAnswers({
    attempts: rows
      .filter((row) => isScored(row))
      .map((row) => ({
        ...readLessonAnswer(row),
        answeredAt: row.answeredAt,
        id: row.id,
        isCorrect: row.verdict === "right",
        stepId: row.questionKey,
      })),
    completions: rows
      .filter((row) => row.verdict === "practice")
      // copied-on-purpose: a school and a company each keep answers in a table of their own.
      .flatMap((row) => {
        const { answer } = readLessonAnswer(row);
        const original = findOriginal(rows, row);

        return answer
          ? [
              {
                answer,
                answeredAt: row.answeredAt.toISOString(),
                id: row.id,
                stepId: row.questionKey,
                ...(original && { retryOf: original.id }),
              },
            ]
          : [];
      }),
    lesson: { ...lesson, readingScript: null },
  });

  return [
    ...restored,
    ...rows.filter((row) => row.verdict === "practice").flatMap((row) => toRestoredDispute(row)),
    ...rows
      .filter((row) => row.verdict === "waiting")
      .map((row) => toRestoredWaiting({ readsNext, row, steps: lesson.steps })),
  ].toSorted((a, b) => a.answeredAt.localeCompare(b.answeredAt));
}
