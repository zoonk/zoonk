import "server-only";
import { matching, tables } from "@zoonk/db";
import { type CefrLevel, isCefrLevel } from "@zoonk/utils/cefr";
import { z } from "zod";
import { type AnalyticsEvent, CONVERSATION_EVENT_KINDS } from "../../analytics/events";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag, getUserProgressCacheTag } from "../../cache/tags";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type ConversationTurn } from "../../live-calls/conversation-turn-contract";
import { type OnboardingMissionKey } from "../../onboarding-missions/catalog";
import { trackFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { type ProgressChange } from "../../stats/credit-activity";
import { loadLanguageSkillEvidence } from "../levels/record-language-evidence";
import {
  type ExamScore,
  type WrittenFeedback,
  getFinishedParts,
  scoreReviewedExam,
  writeCallReviewFeedback,
} from "./_utils/conversation-feedback";
import {
  type ConversationRow,
  type SavedScenario,
  readSavedScenario,
} from "./_utils/conversation-view";
import { sentenceMistakeSchema } from "./_utils/sentence-mistakes";
import { settleConversation } from "./_utils/settle-conversation";
import { getSpeakingEvidence } from "./_utils/speaking-evidence";
import { type ReviewClaim } from "./claim-conversation-review";
import { conversationFeedbackSchema } from "./conversation-contract";
import { type OwnedConversation, findOwnedConversation } from "./get-language-conversation";

export type ConversationReview = { feedback: WrittenFeedback | null };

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

/** Kept beside a call's feedback until it settles, which stores the feedback alone. */
const keptCallSchema = z.object({
  mistakes: z.array(sentenceMistakeSchema).default([]),
  understood: z.int().nonnegative().default(0),
});

function readKeptReview(row: ConversationRow): ConversationReview | null {
  const feedback = conversationFeedbackSchema.safeParse(row.feedback);

  if (!feedback.success || !row.generatedAt || !row.model || !row.promptVersion || !row.runId) {
    return null;
  }

  return {
    feedback: {
      feedback: feedback.data,
      ...(feedback.data.kind === "call" && keptCallSchema.parse(row.feedback)),
      provenance: {
        generatedAt: row.generatedAt,
        model: row.model,
        promptVersion: row.promptVersion,
        runId: row.runId,
      },
    },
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

  const { feedback: content, mistakes, provenance, understood } = review.feedback;

  const feedback = {
    ...content,
    ...(mistakes && { mistakes }),
    ...(understood !== undefined && { understood }),
  };

  await writeLearnerChange({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });

    const count =
      (
        await transaction
          .update(tables.languageConversations)
          .set({ feedback, ...provenance })
          .where(
            matching.languageConversations({
              id: conversationId,
              reviewRunId: runId,
              status: "ready",
            }),
          )
      ).rowCount ?? 0;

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

/** Does not store the transcript; a model failure throws. */
export async function scoreConversationCall(input: ReviewStepInput): Promise<ExamScore> {
  const { call, kept } = await readReview(input);
  return kept ? { exam: true, feedback: kept.feedback } : scoreReviewedExam(call);
}

/** Kept on the call, so a retried settle reads the same review back. */
export async function writeConversationCallReview({
  runId,
  score,
  ...input
}: ReviewStepInput & { runId: string; score: ExamScore }): Promise<ConversationReview> {
  const { call, kept } = await readReview(input);

  if (kept) {
    return kept;
  }

  const review = { feedback: score.exam ? score.feedback : await writeCallReviewFeedback(call) };

  await keepReview({ conversationId: input.conversationId, review, runId, userId: input.userId });
  return review;
}

const UNDERSTOOD_FOR_UNIT = 2;

async function trackCall({
  corrections,
  understood,
  owned,
  spokenSeconds,
  userId,
  won,
}: {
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

  const boss: AnalyticsEvent = {
    name: "Boss Finished",
    properties: { boss: "language", passed: won },
  };

  const endsUnit = owned.row.kind === "checkpoint" && owned.checkpointKind !== "weekly";

  await trackLearnerEvents({
    events: endsUnit ? [finished, boss] : [finished],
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

  const feedback = review?.feedback ?? null;

  const objectivesMet = getFinishedParts({
    objectivesMet: owned.row.objectivesMet,
    scenario,
    turns,
  });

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
    corrections: feedback?.feedback.kind === "call" ? feedback.feedback.corrections.length : 0,
    owned,
    spokenSeconds,
    understood,
    userId,
    won,
  });

  revalidateCacheTags([
    getUserProgressCacheTag(userId),
    ...(feedback?.mistakes?.length ? [getLearnerModelCacheTag(userId)] : []),
  ]);

  return { onboardingFinished, progress, status: "completed", won };
}
