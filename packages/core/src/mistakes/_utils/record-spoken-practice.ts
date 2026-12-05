import "server-only";
import { type Mistake } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import {
  loadLanguageStepEvidence,
  writeLanguageStepEvidence,
} from "../../language/levels/record-language-evidence";
import { schedulePronunciationReviews } from "../../language/pronunciation/schedule-pronunciation-reviews";
import { SPOKEN_EVIDENCE_SCORE } from "../../library/language/_utils/grade-spoken-recording";
import { HELD_TAKE_GONE, claimHeldTake } from "../../spoken-takes/_utils/held-takes";
import { type MistakeLessonReplay } from "../mistake-replay";
import { readMistakeSnapshot } from "../mistake-snapshot";
import { mistakePracticeFeedbackSchema } from "../practice-feedback";
import { recordPracticeAnswer } from "./record-practice-answer";

/**
 * Everything counting a notebook replay's spoken take reads, kept with a held take so it counts
 * later as it would have when it was graded.
 */
export const spokenPracticeAnswerSchema = z.object({
  answeredAt: z.iso.datetime(),
  durationMs: z.number(),
  explanation: z.string().nullable(),
  feedback: mistakePracticeFeedbackSchema.pick({
    correctAnswer: true,
    explanation: true,
    lessonResult: true,
    trap: true,
    workedSteps: true,
  }),
  /** The verdict after the drill's rules, which is what counts. */
  isCorrect: z.boolean(),
  lesson: z.custom<MistakeLessonReplay>((value) => isJsonObject(value)),
  practiceBlockId: z.string().nullable(),
  score: z.number(),
  timeZone: z.string(),
  transcript: z.string(),
  wordsToPractice: z.array(z.string()),
});

export type SpokenPracticeAnswer = z.infer<typeof spokenPracticeAnswerSchema>;

/**
 * Records a notebook replay's spoken take at the time it arrived, with its language evidence and
 * the words it missed. A take that was held counts only if this write takes it from the held rows.
 */
export async function recordSpokenPracticeAnswer({
  answer,
  attemptId,
  heldTakeId,
  mistake,
  platform,
  userId,
}: {
  answer: SpokenPracticeAnswer;
  attemptId: string;
  heldTakeId?: string;
  mistake: Mistake;
  platform?: AnalyticsPlatform | null;
  userId: string;
}) {
  const { lesson } = answer;
  const { step } = lesson;

  const evidence = await loadLanguageStepEvidence({
    isCorrect: answer.score >= SPOKEN_EVIDENCE_SCORE,
    lesson: { level: lesson.level, targetLanguage: lesson.targetLanguage },
    step: { kind: "spokenAnswer", wordId: null },
    userId,
  });

  const snapshot = readMistakeSnapshot(mistake.snapshot);
  const targetText = step.kind === "spokenAnswer" ? step.content.targetText : null;

  const targetLanguage =
    step.kind === "spokenAnswer" ? step.content.language : lesson.targetLanguage;

  const outcome = await recordPracticeAnswer({
    answer: {
      answer: {
        kind: "spoken",
        practiceBlockId: answer.practiceBlockId,
        practiceFeedback: answer.feedback,
        practiceMistakeId: mistake.id,
        transcript: answer.transcript,
      },
      answeredAt: new Date(answer.answeredAt),
      attemptId,
      graded: { durationMs: answer.durationMs, isCorrect: answer.isCorrect, score: answer.score },
      language: lesson.language,
      mistake: {
        questionText: snapshot.question,
        snapshot: {
          ...snapshot,
          answer: answer.transcript,
          correctAnswer: targetText,
          explanation: answer.explanation,
          replay: { kind: "lesson", lesson },
        },
      },
      practiceQuestion: { id: step.id, kind: "lesson" },
      skillId: mistake.skillId,
      stepId: mistake.stepId,
      targetLanguage: lesson.targetLanguage,
      timeZone: answer.timeZone,
      userId,
    },
    claim: heldTakeId
      ? async (transaction) =>
          (await claimHeldTake(transaction, heldTakeId)) ? null : HELD_TAKE_GONE
      : undefined,
    mistakeId: mistake.id,
    platform,
    run: answer.practiceBlockId ? { blockId: answer.practiceBlockId } : undefined,
    withAnswer: evidence
      ? async (transaction, attempt) => {
          if (attempt.evidence === "replay") {
            await writeLanguageStepEvidence(transaction, evidence);
          }
        }
      : undefined,
  });

  if (
    outcome.status === "recorded" &&
    outcome.recorded.attempt.evidence === "replay" &&
    targetLanguage
  ) {
    await schedulePronunciationReviews({
      missedIn: targetText,
      now: new Date(answer.answeredAt),
      targetLanguage,
      timeZone: answer.timeZone,
      userId,
      userLanguage: lesson.language,
      words: answer.wordsToPractice,
    });
  }

  return outcome;
}
