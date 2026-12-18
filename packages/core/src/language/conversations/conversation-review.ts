import "server-only";
import { type CefrLevel, isCefrLevel, parseCefrScore } from "@zoonk/utils/cefr";
import { type AnalyticsEvent, CONVERSATION_EVENT_KINDS } from "../../analytics/events";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type OnboardingMissionKey } from "../../onboarding-missions/catalog";
import { trackFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { type ProgressChange } from "../../stats/credit-activity";
import { getExamTaskEvidence } from "../exam-speaking/speaking-evidence";
import { loadLanguageSkillEvidence } from "../levels/record-language-evidence";
import { type LevelEvidence } from "../levels/skill-level-rules";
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
import { type ReviewClaim } from "./claim-conversation-review";
import { type ConversationTurn, conversationFeedbackSchema } from "./conversation-contract";
import { getMetObjectives, hasPassedConversation } from "./conversation-rules";
import { type OwnedConversation, findOwnedConversation } from "./get-language-conversation";

export type ConversationReview = { feedback: WrittenFeedback | null; objectivesMet: string[] };

export type ConversationReviewInput = {
  connectionId: string;
  conversationId: string;
  replaces?: string;
  spokenSeconds: number;
  timeZone: string;
  turns: ConversationTurn[];
  usedHelp: boolean;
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

function readKeptReview(row: ConversationRow): ConversationReview | null {
  const feedback = conversationFeedbackSchema.safeParse(row.feedback);

  if (!feedback.success || !row.generatedAt || !row.model || !row.promptVersion || !row.runId) {
    return null;
  }

  return {
    feedback: {
      feedback: feedback.data,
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

  const { feedback, provenance } = review.feedback;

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

/** An exam's score, the review's other model call; a practice call's feedback needs its objectives. */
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

  const feedback = score.exam
    ? score.feedback
    : await writeCallReviewFeedback({ ...call, objectivesMet });

  const review = { feedback, objectivesMet };

  await keepReview({ conversationId: input.conversationId, review, runId, userId: input.userId });
  return review;
}

function getSpeakingEvidence({
  feedback,
  level,
  objectivesMet,
  scenario,
  spokenSeconds,
}: {
  feedback: WrittenFeedback | null;
  level: CefrLevel;
  objectivesMet: number;
  scenario: SavedScenario;
  spokenSeconds: number;
}): LevelEvidence | null {
  if (spokenSeconds === 0) {
    return null;
  }

  if (scenario.examTask) {
    return getExamTaskEvidence({
      feedback: feedback?.feedback.kind === "examSpeaking" ? feedback.feedback : null,
      snapshot: scenario.examTask,
    });
  }

  return {
    ceiling: parseCefrScore(level) ?? 0,
    correct: objectivesMet,
    total: scenario.objectives.length,
  };
}

async function trackCall({
  objectives,
  objectivesMet,
  owned,
  spokenSeconds,
  userId,
  won,
}: {
  objectives: number;
  objectivesMet: number;
  owned: OwnedConversation;
  spokenSeconds: number;
  userId: string;
  won: boolean;
}) {
  const finished: AnalyticsEvent = {
    name: "Conversation Finished",
    properties: {
      conversation_kind: CONVERSATION_EVENT_KINDS[owned.row.kind],
      objectives,
      objectives_met: objectivesMet,
      spoken_seconds: spokenSeconds,
      target_language: owned.row.targetLanguage,
    },
  };

  const challenge: AnalyticsEvent =
    owned.checkpointKind === "weekly"
      ? {
          name: "Big Challenge Finished",
          properties: { correct: objectivesMet, questions: objectives },
        }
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
  usedHelp,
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
      : getMetObjectives({ labels: owned.row.objectivesMet, objectives: scenario.objectives }),
  };

  const evidence = getSpeakingEvidence({
    feedback,
    level,
    objectivesMet: objectivesMet.length,
    scenario,
    spokenSeconds,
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
      objectives: scenario.objectives.length,
      objectivesMet,
      reviewRunId: runId,
      row: owned.row,
      speakingEvidence,
      spokenSeconds,
      timeZone,
      usedHelp,
      userId,
    }),
  );

  const won = hasPassedConversation({
    objectives: scenario.objectives.length,
    objectivesMet: objectivesMet.length,
  });

  if (!progress) {
    return { onboardingFinished, progress: null, status: "completed", won };
  }

  await trackCall({
    objectives: scenario.objectives.length,
    objectivesMet: objectivesMet.length,
    owned,
    spokenSeconds,
    userId,
    won,
  });

  revalidateCacheTags([getUserProgressCacheTag(userId)]);

  return { onboardingFinished, progress, status: "completed", won };
}
