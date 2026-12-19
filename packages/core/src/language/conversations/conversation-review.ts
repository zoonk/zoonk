import "server-only";
import { type CefrLevel, isCefrLevel } from "@zoonk/utils/cefr";
import { z } from "zod";
import { type AnalyticsEvent, CONVERSATION_EVENT_KINDS } from "../../analytics/events";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type OnboardingMissionKey } from "../../onboarding-missions/catalog";
import { trackFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { type ProgressChange } from "../../stats/credit-activity";
import { loadLanguageSkillEvidence } from "../levels/record-language-evidence";
import {
  type ExamScore,
  type WrittenFeedback,
  checkReviewedObjectives,
  getExamTaskObjectives,
  scoreReviewedExam,
  writeCallReviewFeedback,
} from "./_utils/conversation-feedback";
import {
  type ConversationRow,
  type SavedScenario,
  readSavedScenario,
} from "./_utils/conversation-view";
import { settleConversation } from "./_utils/settle-conversation";
import { getSpeakingEvidence } from "./_utils/speaking-evidence";
import { type ReviewClaim } from "./claim-conversation-review";
import { type ConversationTurn, conversationFeedbackSchema } from "./conversation-contract";
import { getMetObjectives } from "./conversation-rules";
import { type OwnedConversation, findOwnedConversation } from "./get-language-conversation";

export type ConversationReview = { feedback: WrittenFeedback | null; objectivesMet: string[] };

export type ConversationReviewInput = {
  connectionId: string;
  conversationId: string;
  replaces?: string;
  spokenSeconds: number;
  timeZone: string;
  turns: ConversationTurn[];
  userId: string;
};

export type ConversationReviewOutcome =
  | Exclude<ReviewClaim, { status: "owner" | "settled" }>
  | {
      /** Onboarding missions the call's settlement finished, for the request that ends the call. */
      onboardingFinished: OnboardingMissionKey[];
      progress: { brainPower: ProgressChange; energy: ProgressChange } | null;
      status: "completed";
      won: boolean;
    };

type ReviewedCall = { level: CefrLevel; owned: OwnedConversation; scenario: SavedScenario };

async function loadReviewedCall({
  conversationId,
  userId,
}: {
  conversationId: string;
  userId: string;
}): Promise<ReviewedCall> {
  const owned = await findOwnedConversation({ conversationId, userId });
  const scenario = owned ? readSavedScenario(owned.row) : null;

  if (!owned || !scenario || !isCefrLevel(owned.row.level)) {
    throw new Error(`Conversation ${conversationId} can't be reviewed`);
  }

  return { level: owned.row.level, owned, scenario };
}

const keptCount = z.object({ understood: z.int().nonnegative().default(0) });

function readKeptReview(row: ConversationRow): ConversationReview | null {
  const feedback = conversationFeedbackSchema.safeParse(row.feedback);

  if (!feedback.success || !row.generatedAt || !row.model || !row.promptVersion || !row.runId) {
    return null;
  }

  return {
    feedback: {
      feedback: feedback.data,
      ...(feedback.data.kind === "call" && {
        understood: keptCount.parse(row.feedback).understood,
      }),
      provenance: {
        generatedAt: row.generatedAt,
        model: row.model,
        promptVersion: row.promptVersion,
        runId: row.runId,
      },
    },
    objectivesMet: row.objectivesMet,
  };
}

async function keepReview({
  conversationId,
  review,
  runId,
  userId,
}: {
  conversationId: string;
  review: ConversationReview;
  runId: string;
  userId: string;
}): Promise<void> {
  if (!review.feedback) {
    return;
  }

  const { feedback: content, provenance, understood } = review.feedback;
  const feedback = understood === undefined ? content : { ...content, understood };

  await writeLearnerChange({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });

    const { count } = await transaction.languageConversation.updateMany({
      data: { feedback, objectivesMet: review.objectivesMet, ...provenance },
      where: { id: conversationId, reviewRunId: runId, status: "ready" },
    });

    return count === 0 ? unchanged(null) : null;
  });
}

type ReviewStepInput = Pick<
  ConversationReviewInput,
  "conversationId" | "spokenSeconds" | "turns" | "userId"
>;

/** A review kept by an earlier attempt is read back, so a retried step never asks a model again. */
async function readReview({ conversationId, spokenSeconds, turns, userId }: ReviewStepInput) {
  const { level, owned, scenario } = await loadReviewedCall({ conversationId, userId });
  const call = { level, row: owned.row, scenario, spokenSeconds, turns, userId };

  return { call, kept: readKeptReview(owned.row) };
}

/** One of the review's model calls. Does not store the transcript; a model failure throws. */
export async function checkConversationCallObjectives(input: ReviewStepInput): Promise<string[]> {
  const { call, kept } = await readReview(input);
  return kept ? kept.objectivesMet : checkReviewedObjectives(call);
}

/** The exam score runs alongside the part check. */
export async function scoreConversationCall(input: ReviewStepInput): Promise<ExamScore> {
  const { call, kept } = await readReview(input);
  return kept ? { exam: true, feedback: kept.feedback } : scoreReviewedExam(call);
}

/** Kept on the call, so a retried settle reads the same review back. */
export async function writeConversationCallReview({
  objectivesMet,
  runId,
  score,
  ...input
}: ReviewStepInput & {
  objectivesMet: string[];
  runId: string;
  score: ExamScore;
}): Promise<ConversationReview> {
  const { call, kept } = await readReview(input);

  if (kept) {
    return kept;
  }

  const feedback = score.exam ? score.feedback : await writeCallReviewFeedback(call);

  const review = { feedback, objectivesMet };

  await keepReview({ conversationId: input.conversationId, review, runId, userId: input.userId });
  return review;
}

const UNDERSTOOD_FOR_UNIT = 2;

async function trackCall({
  answers,
  corrections,
  understood,
  owned,
  spokenSeconds,
  userId,
  won,
}: {
  answers: number;
  corrections: number;
  understood: number;
  owned: OwnedConversation;
  spokenSeconds: number;
  userId: string;
  won: boolean;
}) {
  const finished: AnalyticsEvent = {
    name: "Conversation Finished",
    properties: {
      conversation_kind: CONVERSATION_EVENT_KINDS[owned.row.kind],
      corrections,
      spoken_seconds: spokenSeconds,
      target_language: owned.row.targetLanguage,
      understood,
    },
  };

  const challenge: AnalyticsEvent =
    owned.checkpointKind === "weekly"
      ? { name: "Big Challenge Finished", properties: { correct: understood, questions: answers } }
      : { name: "Boss Finished", properties: { boss: "language", passed: won } };

  await trackLearnerEvents({
    events: owned.row.kind === "checkpoint" ? [finished, challenge] : [finished],
    goalId: owned.row.goalId,
    locale: owned.row.language,
    userId,
  });
}

/** Only the run holding the call's review claim may settle it. */
export async function settleConversationReview({
  conversationId,
  review,
  runId,
  spokenSeconds,
  timeZone,
  userId,
  turns,
}: Omit<ConversationReviewInput, "connectionId"> & {
  review: ConversationReview | null;
  runId: string;
}): Promise<ConversationReviewOutcome> {
  const { level, owned, scenario } = await loadReviewedCall({ conversationId, userId });

  const { feedback, objectivesMet } = review ?? {
    feedback: null,
    objectivesMet: scenario.examTask
      ? getExamTaskObjectives({ scenario, turns })
      : getMetObjectives({
          labels: owned.row.objectivesMet,
          objectives: scenario.objectives ?? [],
        }),
  };

  const answers = turns.filter(
    (turn, index) => turn.speaker === "learner" && turns[index - 1]?.speaker !== "learner",
  ).length;

  // A review that failed after its retries never costs the learner the unit: their answers count.
  const understood = Math.min(answers, feedback?.understood ?? answers);
  const won = understood >= UNDERSTOOD_FOR_UNIT;

  const evidence = getSpeakingEvidence({
    answers,
    feedback,
    level,
    objectivesMet: objectivesMet.length,
    scenario,
    spokenSeconds,
    understood,
  });

  const speakingEvidence =
    evidence &&
    (await loadLanguageSkillEvidence({
      evidence,
      language: owned.row.targetLanguage,
      skill: "speaking",
      userId,
    }));

  const { finished: onboardingFinished, result: progress } = await trackFinishedMissions(() =>
    settleConversation({
      checkpointKind: owned.checkpointKind,
      feedback,
      objectivesMet,
      reviewRunId: runId,
      row: owned.row,
      speakingEvidence,
      spoke: answers > 0,
      spokenSeconds,
      testParts: scenario.objectives?.length ?? null,
      timeZone,
      unitEvidence: won,
      userId,
    }),
  );

  if (!progress) {
    return { onboardingFinished, progress: null, status: "completed", won };
  }

  await trackCall({
    answers,
    corrections: feedback?.feedback.kind === "call" ? feedback.feedback.corrections.length : 0,
    owned,
    spokenSeconds,
    understood,
    userId,
    won,
  });

  revalidateCacheTags([getUserProgressCacheTag(userId)]);

  return { onboardingFinished, progress, status: "completed", won };
}
