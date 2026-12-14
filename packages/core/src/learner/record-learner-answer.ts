import "server-only";
import {
  type Attempt,
  type AttemptEvidence,
  type LearnerSkill,
  type Mistake,
  type TransactionClient,
} from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { after } from "next/server";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../cache/tags";
import { grantGlasses } from "../milestones/grant-glasses";
import { hasPracticeCredit } from "../mistakes/_utils/practice-claim";
import { fixMistakesAnsweredRight } from "../mistakes/fix-mistakes";
import { type RecordedMistakeSnapshot as MistakeSnapshot } from "../mistakes/mistake-snapshot";
import { recordMistake } from "../mistakes/record-mistake";
import { type AnswerLookups, loadAnswerSkill } from "./_utils/answer-lookups";
import { createLearnerAttempt, writeAttemptAttribution } from "./_utils/create-learner-attempt";
import { adoptStudyZone } from "./_utils/goal-time-zone";
import { type LessonAnswerRun, getAttemptEvidence } from "./_utils/lesson-answer-evidence";
import { loadRecentSkillAnswers } from "./_utils/skill-answer-history";
import { applyAnswerToLearnerSkill } from "./_utils/update-learner-skill";
import { type SkillReview, getAnswerEvents } from "./answer-events";
import { type GradedAnswer } from "./answer-rating";

/** Diagnostics never create notebook mistakes and update memory only when correct or already being learned. */
type LearnerAnswerPurpose = "diagnostic" | "learning";

export type LearnerAnswer = {
  answer: JsonObject;
  answeredAt?: Date;
  /** Reuse the client attempt id across retries to prevent recording the same answer twice. */
  attemptId?: string;
  evidence?: AttemptEvidence | null;
  lessonRun?: LessonAnswerRun;
  focusTestId?: string | null;
  graded: GradedAnswer;
  /** Placement remains diagnostic evidence even when asked inside a session. */
  isPlacement?: boolean;
  itemId?: string | null;
  language: string;
  /** For wrong learning answers: what the notebook keeps and what its cause reads. */
  mistake?: { questionText: string; snapshot: MistakeSnapshot; timeLimitMs?: number | null } | null;
  mockExamId?: string | null;
  /** The notebook entry a practice drill targets; a right answer on a later day fixes it. */
  practicedMistakeId?: string | null;
  practiceQuestion?: { kind: "item" | "lesson"; id: string };
  purpose: LearnerAnswerPurpose;
  skillId?: string | null;
  stepId?: string | null;
  /** When the answer itself starts practice, its goal or the active one for unscoped practice. */
  startsPractice?: { goalId?: string };
  studySessionId?: string | null;
  targetLanguage?: string | null;
  timeZone: string;
  userId: string;
};

export type RecordedLearnerAnswer = {
  attempt: Attempt;
  fixedMistakeIds: string[];
  learnerSkill: LearnerSkill | null;
  mistake: Mistake | null;
};

type AnswerContext = {
  answeredAt: Date;
  before: LearnerSkill | null;
  input: LearnerAnswer;
  itemId: string | null;
  skillId: string | null;
  stepId: string | null;
  transaction: TransactionClient;
};

function hasUnfinishedDueReview({
  answeredAt,
  before,
  input,
}: Pick<AnswerContext, "answeredAt" | "before" | "input">) {
  if (input.purpose !== "diagnostic" || input.studySessionId || !before?.due || before.reps === 0) {
    return false;
  }

  const today = getDateInTimeZone({ date: answeredAt, timeZone: input.timeZone });
  const dueDay = getDateInTimeZone({ date: before.due, timeZone: input.timeZone });
  const lastReview = before.lastReviewedAt;

  return (
    dueDay <= today &&
    (!lastReview || getDateInTimeZone({ date: lastReview, timeZone: input.timeZone }) < today)
  );
}

async function updateMemory({
  answeredAt,
  before,
  input,
  skillId,
  transaction,
}: AnswerContext): Promise<SkillReview | null> {
  const isUnderway = (before?.reps ?? 0) > 0;
  const updates = input.purpose === "learning" || input.graded.isCorrect || isUnderway;

  if (!skillId || !updates || hasUnfinishedDueReview({ answeredAt, before, input })) {
    return null;
  }

  return applyAnswerToLearnerSkill(
    {
      answer: input.graded,
      learning: input.purpose === "learning",
      memory: before,
      reviewedAt: answeredAt,
      skillId,
      timeZone: input.timeZone,
      userId: input.userId,
    },
    transaction,
  );
}

function fixAnsweredMistakes({ answeredAt, input, itemId, stepId, transaction }: AnswerContext) {
  if (!input.graded.isCorrect || input.answer.dontKnow === true) {
    return { fixed: [], replayed: false };
  }

  return fixMistakesAnsweredRight(
    {
      answeredAt,
      itemId,
      practiceQuestion: input.practiceQuestion,
      practicedMistakeId: input.practicedMistakeId,
      questionText: input.mistake?.snapshot.question,
      replay: input.mistake?.snapshot.replay,
      stepId,
      timeZone: input.timeZone,
      userId: input.userId,
    },
    transaction,
  );
}

async function saveNotebookMiss({
  attemptId,
  context,
  practiceCredit,
}: {
  attemptId: string;
  context: AnswerContext;
  practiceCredit: boolean;
}) {
  const { answeredAt, before, input, itemId, skillId, stepId, transaction } = context;
  const entry = input.mistake;

  if (input.graded.isCorrect || input.purpose !== "learning" || !entry) {
    return null;
  }

  if (!practiceCredit && input.practicedMistakeId) {
    await transaction.mistake.updateMany({
      data: { missedAt: answeredAt },
      where: {
        id: input.practicedMistakeId,
        missedAt: { lt: answeredAt },
        status: "open",
        userId: input.userId,
      },
    });

    return null;
  }

  const recent = await loadRecentSkillAnswers({
    excludeAttemptId: attemptId,
    skillId,
    transaction,
    userId: input.userId,
  });

  return recordMistake(
    {
      attemptId,
      itemId,
      language: input.language,
      missedAt: answeredAt,
      practicedMistakeId: input.practicedMistakeId,
      signals: {
        dontKnow: input.answer.dontKnow === true,
        durationMs: input.graded.durationMs,
        misconception: entry.snapshot.misconception,
        questionText: entry.questionText,
        recentSkillAnswers: recent,
        skillState: before?.state ?? "new",
        timeLimitMs: entry.timeLimitMs,
      },
      skillId,
      snapshot: entry.snapshot,
      stepId,
      targetLanguage: input.targetLanguage,
      userId: input.userId,
    },
    transaction,
  );
}

/** Internal: callers must authorize the learner and grade the answer before supplying input.userId. */
export async function persistLearnerAnswer({
  input: answer,
  lookups,
  transaction,
}: {
  input: LearnerAnswer;
  lookups?: AnswerLookups;
  transaction: TransactionClient;
}) {
  const answeredAt = answer.answeredAt ?? new Date();

  const input = answer.startsPractice
    ? {
        ...answer,
        timeZone: await adoptStudyZone(transaction, {
          goalId: answer.startsPractice.goalId,
          now: answeredAt,
          timeZone: answer.timeZone,
          userId: answer.userId,
        }),
      }
    : answer;

  const practiceCredit = input.practicedMistakeId
    ? await hasPracticeCredit({
        answeredAt,
        mistakeId: input.practicedMistakeId,
        timeZone: input.timeZone,
        transaction,
        userId: input.userId,
      })
    : true;

  const { before, skillId, written } = await loadAnswerSkill({
    lookups,
    skillId: input.skillId ?? null,
    transaction,
    userId: input.userId,
  });

  const context: AnswerContext = {
    answeredAt,
    before,
    input,
    itemId: input.itemId ?? null,
    skillId,
    stepId: input.stepId ?? null,
    transaction,
  };

  const evidence = practiceCredit ? await getAttemptEvidence(context) : null;

  const attempt = await createLearnerAttempt({
    answeredAt: context.answeredAt,
    input: { ...input, evidence, itemId: context.itemId, skillId, stepId: context.stepId },
    transaction,
  });

  const review = practiceCredit && !written ? await updateMemory(context) : null;
  const { fixed: fixedMistakes, replayed } = await fixAnsweredMistakes(context);

  const notebook = await saveNotebookMiss({ attemptId: attempt.id, context, practiceCredit });
  const fixedMistakeIds = fixedMistakes.map(({ id }) => id);

  const glasses =
    fixedMistakeIds.length > 0
      ? await grantGlasses(transaction, { glasses: "flipUp", userId: input.userId })
      : null;

  const recordedAttempt = await writeAttemptAttribution({
    attempt,
    cause: notebook?.cause ?? null,
    fixedMistakeIds,
    glasses,
    notebookMistake: notebook?.mistake,
    replayed: replayed || notebook?.replayed === true,
    transaction,
  });

  const events = getAnswerEvents({
    answeredAt: context.answeredAt,
    fixedMistakes,
    isCorrect: input.graded.isCorrect,
    review,
    timeZone: input.timeZone,
  });

  const result: RecordedLearnerAnswer = {
    attempt: recordedAttempt,
    fixedMistakeIds,
    learnerSkill: review?.after ?? context.before,
    mistake: notebook?.mistake ?? null,
  };

  return { events, recorded: result };
}

/**
 * Publish only after the enclosing transaction commits, so a rollback has no external effects.
 * `platform` is null for an answer a sweep counts, which no app sent in this request.
 */
export function publishLearnerAnswer({
  events,
  platform,
  userId,
}: {
  events: ReturnType<typeof getAnswerEvents>;
  platform?: AnalyticsPlatform | null;
  userId: string;
}): void {
  revalidateCacheTags([getLearnerModelCacheTag(userId)]);

  if (events.length > 0) {
    after(() => trackLearnerEvents({ events, platform, userId }));
  }
}
