import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { CourseLevel } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type AnalyticsPlatform } from "../../../analytics/shared-properties";
import {
  loadSpokenAnswerEvidence,
  writeLanguageStepEvidence,
} from "../../../language/levels/record-language-evidence";
import {
  findPronunciationReviewWords,
  schedulePronunciationReviews,
} from "../../../language/pronunciation/schedule-pronunciation-reviews";
import {
  type LineRecall,
  lineRecallSchema,
  toSpokenRecall,
} from "../../../language/words/line-recall";
import {
  type RecordedOutcome,
  type RefusedOutcome,
  recordAnswerOnce,
} from "../../../learner/_utils/answer-once";
import { findClosingAnswer } from "../../../lesson-player/_utils/answer-recording";
import { findOpenLessonRun } from "../../../lesson-player/_utils/lesson-runs";
import { findClosingOpenerAnswer } from "../../../lesson-player/_utils/opener-run";
import { type MistakeReplay } from "../../../mistakes/mistake-replay";
import { BROUGHT_BACK_BY } from "../../../mistakes/practice-answer";
import { recordLessonWindowAnswer } from "../../../sessions/_utils/record-lesson-window";
import { HELD_TAKE_GONE, claimHeldTake } from "../../../spoken-takes/_utils/held-takes";
import { type SpokenWordResult } from "../spoken-answer-match";
import { type SpokenStep } from "./find-spoken-step";

/**
 * Everything counting a lesson's spoken take reads, kept with a held take so it counts later
 * exactly as it would have when it was graded, even after the step changes.
 */
export const spokenLessonAnswerSchema = z.object({
  /** The lesson an opener came back in, and when its run started; absent for the lesson's own screen. */
  broughtBackBy: z.object({ lessonId: z.string(), runStartedAt: z.iso.datetime() }).optional(),
  durationMs: z.number(),
  explanation: z.string().nullable(),
  isCorrect: z.boolean(),
  recall: lineRecallSchema.optional(),
  receivedAt: z.iso.datetime(),
  /** The open run of the lesson when the take arrived; without one the answer counts as guided. */
  runStartedAt: z.iso.datetime().nullable(),
  score: z.number(),
  step: z.object({
    id: z.string(),
    learnerLanguage: z.string(),
    lessonId: z.string(),
    level: z.enum(CourseLevel),
    prompt: z.string(),
    replay: z.custom<MistakeReplay>((value) => isJsonObject(value)),
    skillId: z.string().nullable(),
    targetLanguage: z.string(),
    targetText: z.string(),
  }),
  studySessionId: z.string().nullable(),
  timeZone: z.string(),
  transcript: z.string(),
  /** Whether the learner uncovered the line before saying it. Absent for a line that was in view. */
  usedHelp: z.boolean().optional(),
  wordsToPractice: z.array(z.string()),
});

export type SpokenLessonAnswer = z.infer<typeof spokenLessonAnswerSchema>;

/** Only a recording that says whether the learner looked comes from a screen that hid the line. */
export function recalled({
  grade,
  step: { targetLanguage, targetText },
  usedHelp,
}: {
  grade: Parameters<typeof toSpokenRecall>[0]["grade"];
  step: { targetLanguage: string; targetText: string };
  usedHelp?: boolean;
}): { recall?: LineRecall } {
  return usedHelp === undefined
    ? {}
    : {
        recall: toSpokenRecall({
          grade,
          language: targetLanguage,
          line: targetText,
          looked: usedHelp,
        }),
      };
}

export async function toSpokenLessonAnswer({
  broughtBackBy,
  durationMs,
  grade,
  receivedAt,
  step,
  studySessionId,
  timeZone,
  usedHelp,
  userId,
}: {
  broughtBackBy?: SpokenLessonAnswer["broughtBackBy"];
  durationMs: number;
  grade: {
    explanation: string | null;
    isCorrect: boolean;
    score: number;
    transcript: string;
    words: readonly SpokenWordResult[];
    wordsToPractice: readonly { text: string }[];
  };
  receivedAt: string;
  step: SpokenStep;
  studySessionId: string | null;
  timeZone: string;
  usedHelp?: boolean;
  userId: string;
}): Promise<SpokenLessonAnswer> {
  const run = broughtBackBy ? null : await findOpenLessonRun({ lessonId: step.lessonId, userId });

  return {
    ...(broughtBackBy && { broughtBackBy }),
    durationMs,
    explanation: grade.explanation,
    isCorrect: grade.isCorrect,
    // Only an app that hides the line can play an opener.
    ...recalled({ grade, step, usedHelp: usedHelp ?? (broughtBackBy ? false : undefined) }),
    receivedAt,
    runStartedAt: run ? run.startedAt.toISOString() : null,
    score: grade.score,
    step: {
      id: step.id,
      learnerLanguage: step.learnerLanguage,
      lessonId: step.lessonId,
      level: step.level,
      prompt: step.content.prompt,
      replay: step.replay,
      skillId: step.skillId,
      targetLanguage: step.targetLanguage,
      targetText: step.targetText,
    },
    studySessionId,
    timeZone,
    transcript: grade.transcript,
    ...(usedHelp !== undefined && { usedHelp }),
    wordsToPractice: grade.wordsToPractice.map((word) => word.text),
  };
}

/**
 * Records a lesson's spoken take at the time it arrived, with its language evidence, lesson window
 * and the words it missed. A take that was held counts only if this write takes it from the held
 * rows. A screen another answer already closed refuses it with that answer's id.
 */
export async function recordSpokenLessonAnswer({
  answer,
  attemptId,
  heldTakeId,
  platform,
  userId,
}: {
  answer: SpokenLessonAnswer;
  attemptId: string;
  heldTakeId?: string;
  platform?: AnalyticsPlatform | null;
  userId: string;
}): Promise<RecordedOutcome | RefusedOutcome<string>> {
  const { broughtBackBy, step } = answer;
  const question = `${step.prompt}\n${step.targetText}`;
  const answeredAt = new Date(answer.receivedAt);

  const [evidence, reviewWords] = await Promise.all([
    loadSpokenAnswerEvidence({
      lesson: { level: step.level, targetLanguage: step.targetLanguage },
      score: answer.score,
      userId,
    }),
    findPronunciationReviewWords({
      lessonId: step.lessonId,
      missedIn: step.targetText,
      targetLanguage: step.targetLanguage,
      words: answer.wordsToPractice,
    }),
  ]);

  return recordAnswerOnce({
    answer: {
      answer: {
        kind: "spoken",
        transcript: answer.transcript,
        ...(answer.usedHelp !== undefined && { usedHelp: answer.usedHelp }),
        ...(broughtBackBy && { [BROUGHT_BACK_BY]: broughtBackBy.lessonId }),
      },
      answeredAt,
      attemptId,
      graded: {
        durationMs: answer.durationMs,
        isCorrect: answer.isCorrect,
        score: answer.score,
        usedHint: answer.usedHelp ?? false,
      },
      language: step.learnerLanguage,
      mistake: {
        questionText: question,
        snapshot: {
          answer: answer.transcript,
          correctAnswer: step.targetText,
          explanation: answer.explanation,
          format: "spoken",
          question,
          replay: step.replay,
        },
      },
      ...(answer.runStartedAt
        ? { lessonRun: { lessonId: step.lessonId, startedAt: new Date(answer.runStartedAt) } }
        : { evidence: broughtBackBy ? "independent" : "guided" }),
      purpose: "learning",
      recall: answer.recall,
      skillId: step.skillId,
      stepId: step.id,
      studySessionId: answer.studySessionId,
      targetLanguage: step.targetLanguage,
      timeZone: answer.timeZone,
      userId,
    },
    platform,
    refuse: async (transaction: TransactionClient) => {
      if (heldTakeId && !(await claimHeldTake(transaction, heldTakeId))) {
        return HELD_TAKE_GONE;
      }

      if (broughtBackBy) {
        return findClosingOpenerAnswer({
          client: transaction,
          opened: {
            lessonId: broughtBackBy.lessonId,
            run: { startedAt: new Date(broughtBackBy.runStartedAt) },
          },
          stepId: step.id,
          userId,
        });
      }

      return findClosingAnswer({
        client: transaction,
        isCorrect: answer.isCorrect,
        lessonId: step.lessonId,
        stepId: step.id,
        until: answeredAt,
        userId,
      });
    },
    withAnswer: async (transaction, attempt) => {
      if (evidence && !broughtBackBy) {
        await writeLanguageStepEvidence(transaction, evidence);
      }

      if (!broughtBackBy) {
        await recordLessonWindowAnswer(transaction, {
          attempt,
          kind: "spokenAnswer",
          lessonId: step.lessonId,
        });
      }

      if (reviewWords) {
        await schedulePronunciationReviews(transaction, {
          found: reviewWords,
          now: answeredAt,
          timeZone: answer.timeZone,
          userId,
          userLanguage: step.learnerLanguage,
        });
      }
    },
  });
}
