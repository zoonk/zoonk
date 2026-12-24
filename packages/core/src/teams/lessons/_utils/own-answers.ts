import "server-only";
import { type TeamsOwnAnswer } from "@zoonk/db";
import { z } from "zod";
import { NOT_CHECKED, toCheckResult } from "../../../lesson-player/_utils/check-results";
import { type LessonAnswerVerdict } from "../../../lesson-player/_utils/grade-lesson-answer";
import { restoreAnswers } from "../../../lesson-player/_utils/restore-run-answers";
import { getStepSampleAnswer } from "../../../lesson-player/_utils/step-sample-answer";
import {
  type LessonStepAnswer,
  type LessonStepCheckResult,
  type LibraryLessonRun,
  lessonStepAnswerSchema,
} from "../../../lesson-player/contract";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "../../../lesson-player/playable-lesson";
import { toJson } from "./to-json";

/**
 * `unmarked`: only a reader could judge it and none did, so the lesson's own answer shows and it counts as
 * answered. `practice`: a second go, or an activity nobody marks.
 */
const VERDICTS = ["practice", "right", "unmarked", "wrong"] as const;

export type OwnVerdict = (typeof VERDICTS)[number];

const savedSchema = z.object({
  /** Null when it no longer fits what an answer is. */
  answer: z.unknown().transform((value) => lessonStepAnswerSchema.safeParse(value).data ?? null),
  /** A model was asked to mark it, which happens once whoever sends it again. */
  isAsked: z.boolean().default(false),
  /** As the grader gave it: null for a choice, which is right or wrong. */
  score: z.number().nullable(),
  verdict: z.enum(VERDICTS),
});

export type SavedAnswer = z.infer<typeof savedSchema>;

export function toSavedAnswer({
  answer,
  isAsked = false,
  score,
  verdict,
}: {
  answer: LessonStepAnswer;
  isAsked?: boolean;
  score: number | null;
  verdict: OwnVerdict;
}): Pick<TeamsOwnAnswer, "score"> & { answer: ReturnType<typeof toJson> } {
  return {
    answer: toJson({ answer, isAsked, score, verdict }),
    score:
      verdict === "right" || verdict === "wrong" ? (score ?? Number(verdict === "right")) : null,
  };
}

export function readSavedAnswer({ answer }: Pick<TeamsOwnAnswer, "answer">): SavedAnswer {
  return savedSchema.parse(answer);
}

export function isMarked({ verdict }: Pick<SavedAnswer, "verdict">): boolean {
  return verdict === "right" || verdict === "wrong";
}

export function toUnmarkedResult({
  answerText,
  step,
}: {
  answerText: string | null;
  step: PlayableLibraryStep | undefined;
}): LessonStepCheckResult & { answerText: string | null } {
  const correctAnswer = step ? getStepSampleAnswer(step) : null;
  const verdict: LessonAnswerVerdict = { ...NOT_CHECKED, answerText, correctAnswer };
  return { ...toCheckResult({ savedMistake: false, verdict }), answerText };
}

type Row = Pick<TeamsOwnAnswer, "createdAt" | "id" | "stepId"> & { saved: SavedAnswer };

function toRestoredUnmarked(
  { createdAt, saved: { answer }, stepId }: Row,
  steps: readonly PlayableLibraryStep[],
): LibraryLessonRun["answers"][number] {
  return {
    answer,
    answeredAt: createdAt.toISOString(),
    isCorrect: false,
    result: toUnmarkedResult({
      answerText: answer && "text" in answer ? answer.text : null,
      step: steps.find(({ id }) => id === stepId),
    }),
    stepId,
  };
}

/** What a second go replaces on screen: the screen's first answer, whose verdict stands. */
function findOriginal(rows: readonly Row[], { id, stepId }: Row): Row | null {
  const original = rows.find((other) => other.stepId === stepId);
  return original && original.id !== id ? original : null;
}

/** Their answers as the shared player reads a lesson it resumes. `lesson` holds its own answers. */
export async function restoreOwnAnswers({
  answers,
  lesson,
}: {
  answers: readonly TeamsOwnAnswer[];
  lesson: PlayableLibraryLesson;
}): Promise<LibraryLessonRun["answers"]> {
  const rows: Row[] = answers.map((row) => ({ ...row, saved: readSavedAnswer(row) }));

  const restored = await restoreAnswers({
    attempts: rows
      .filter(({ saved }) => isMarked(saved))
      .map(({ createdAt, id, saved: { answer, score, verdict }, stepId }) => ({
        answer,
        answeredAt: createdAt,
        id,
        isCorrect: verdict === "right",
        score,
        stepId,
      })),
    completions: rows.flatMap((row) => {
      const { createdAt, id, saved, stepId } = row;
      const original = findOriginal(rows, row);

      return saved.verdict === "practice" && saved.answer
        ? [
            {
              answer: saved.answer,
              answeredAt: createdAt.toISOString(),
              id,
              stepId,
              ...(original && { retryOf: original.id }),
            },
          ]
        : [];
    }),
    lesson: { ...lesson, readingScript: null },
  });

  return [
    ...restored,
    ...rows
      .filter(({ saved }) => saved.verdict === "unmarked")
      .map((row) => toRestoredUnmarked(row, lesson.steps)),
  ].toSorted((a, b) => a.answeredAt.localeCompare(b.answeredAt));
}
