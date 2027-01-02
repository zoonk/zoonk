import "server-only";
import { type Mistake } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import {
  loadSpokenAnswerEvidence,
  writeLanguageStepEvidence,
} from "../../language/levels/record-language-evidence";
import {
  findPronunciationReviewWords,
  schedulePronunciationReviews,
} from "../../language/pronunciation/schedule-pronunciation-reviews";
import { lineRecallSchema } from "../../language/words/line-recall";
import { NOTHING_REACHED } from "../../sessions/reached";
import { HELD_TAKE_GONE, claimHeldTake } from "../../spoken-takes/_utils/held-takes";
import { type LessonReplay } from "../mistake-replay";
import { readMistakeSnapshot } from "../mistake-snapshot";
import { type MistakePracticeFeedback, mistakePracticeFeedbackSchema } from "../practice-feedback";
import { type finishPracticeAnswer } from "./practice-feedback";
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
  lesson: z.custom<LessonReplay>((value) => isJsonObject(value)),
  practiceBlockId: z.string().nullable(),
  recall: lineRecallSchema.optional(),
  /**
   * The run the take was part of, so a take nobody moved past settles its run as the learner's next
   * answer would have.
   */
  run: z
    .object({
      answerIds: z.array(z.string()),
      blockId: z.string().optional(),
      goalId: z.string().optional(),
      mockId: z.string().optional(),
      roundId: z.string().optional(),
      skillId: z.string().optional(),
    })
    .nullable(),
  score: z.number(),
  timeZone: z.string(),
  transcript: z.string(),
  wordsToPractice: z.array(z.string()),
});

export type SpokenPracticeAnswer = z.infer<typeof spokenPracticeAnswerSchema>;

/**
 * Records a notebook replay's spoken take at the time it arrived, with its language evidence and
 * the words it missed. A held take counts only while it is still undisputed under the learner's lock.
 */
export async function recordSpokenPracticeAnswer({
  answer,
  attemptId,
  heldTakeId,
  keepForSettlement,
  mistake,
  platform,
  userId,
}: {
  answer: SpokenPracticeAnswer;
  attemptId: string;
  heldTakeId?: string;
  keepForSettlement?: boolean;
  mistake: Mistake;
  platform?: AnalyticsPlatform | null;
  userId: string;
}) {
  const { lesson } = answer;
  const { step } = lesson;

  const snapshot = readMistakeSnapshot(mistake.snapshot);
  const targetText = step.kind === "spokenAnswer" ? step.content.targetText : null;

  const targetLanguage =
    step.kind === "spokenAnswer" ? step.content.language : lesson.targetLanguage;

  const [evidence, reviewWords] = await Promise.all([
    loadSpokenAnswerEvidence({
      lesson: { level: lesson.level, targetLanguage: lesson.targetLanguage },
      score: answer.score,
      userId,
    }),
    targetLanguage
      ? findPronunciationReviewWords({
          lessonId: lesson.lessonId,
          missedIn:
            step.kind === "spokenAnswer"
              ? { line: step.content.targetText, romanization: step.content.romanization ?? null }
              : null,
          targetLanguage,
          words: answer.wordsToPractice,
        })
      : null,
  ]);

  return recordPracticeAnswer({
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
      recall: answer.recall,
      skillId: mistake.skillId,
      stepId: mistake.stepId,
      targetLanguage: lesson.targetLanguage,
      timeZone: answer.timeZone,
      userId,
    },
    claimHeld: heldTakeId
      ? async (transaction) =>
          (await claimHeldTake(transaction, heldTakeId, { keepForSettlement, userId }))
            ? null
            : HELD_TAKE_GONE
      : undefined,
    mistakeId: mistake.id,
    platform,
    run: heldTakeId
      ? { answerIds: [], blockId: answer.practiceBlockId ?? undefined }
      : (answer.run ?? undefined),
    withAnswer: async (transaction, attempt) => {
      if (attempt.evidence !== "replay") {
        return;
      }

      if (evidence) {
        await writeLanguageStepEvidence(transaction, evidence);
      }

      if (reviewWords) {
        await schedulePronunciationReviews(transaction, {
          found: reviewWords,
          now: new Date(answer.answeredAt),
          timeZone: answer.timeZone,
          userId,
          userLanguage: lesson.language,
        });
      }
    },
  });
}

/**
 * A held take hasn't counted, so the mistake stays open, nothing is fixed and the run reaches
 * nothing yet. Its id is the run's answer id: the run's next count includes it unless the learner
 * disputes it first. Counting the run here would count the take before the learner could.
 */
export function heldPracticeFeedback({
  attemptId,
  feedback,
  mistake,
}: {
  attemptId: string;
  feedback: Parameters<typeof finishPracticeAnswer>[0]["feedback"];
  mistake: Mistake;
}): MistakePracticeFeedback {
  return {
    ...feedback,
    answerId: attemptId,
    fixed: false,
    fixedMistakeIds: [],
    isCorrect: false,
    mistakeStatus: mistake.status,
    reached: NOTHING_REACHED,
    requiresLaterDay: false,
  };
}
