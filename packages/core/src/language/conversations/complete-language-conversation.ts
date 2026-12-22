import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { isUuid } from "@zoonk/utils/uuid";
import { after } from "next/server";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { toLearnerScope } from "../../learner/_utils/learner-scope";
import { type OnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-contract";
import {
  noteFinishedMissions,
  trackActivityMissions,
} from "../../onboarding-missions/settle-onboarding-missions";
import { type WeekBeat } from "../../sessions/_utils/week-beat";
import { type MissionMomentView } from "../../sessions/completion-contract";
import { type ProgressCelebration } from "../../sessions/progress-celebration";
import { getLearnerSession } from "../../users/get-session";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { trackCallCanDos } from "../units/can-do-events";
import { type CallEnding } from "./_utils/call-ending";
import { conversationLearnerText } from "./_utils/conversation-script";
import { finishConversationDay } from "./_utils/finish-conversation-day";
import {
  type LanguageConversationCompletionInput,
  type LanguageConversationView,
} from "./conversation-contract";
import {
  type ConversationReviewInput,
  type ConversationReviewOutcome,
} from "./conversation-review";
import { type OwnedConversation, findOwnedConversation } from "./get-language-conversation";

const OVERTIME_SECONDS = 60;
const SECONDS_PER_MINUTE = 60;

export type CompleteLanguageConversationResult =
  | (ProgressCelebration &
      CallEnding & {
        conversation: LanguageConversationView;
        missionMoment: MissionMomentView | null;
        onboardingMissions: OnboardingMissionsView | null;
        status: "completed";
        week: WeekBeat | null;
      })
  | {
      status:
        | "invalid"
        | "notFound"
        | "unauthorized"
        | "conversationEnded"
        | "retryable"
        | "takenOver";
    }
  /** `error` carries the failure it holds, for the route to report. */
  | { error: Error; status: "retryable" };

export type ConversationReviewRuns = {
  failed: (runId: string) => Promise<boolean>;
  /** Rejects when the review run failed. */
  outcome: (runId: string) => Promise<ConversationReviewOutcome>;
  start: (input: ConversationReviewInput) => Promise<string>;
};

function readCallRun({
  input,
  row,
}: {
  input: LanguageConversationCompletionInput;
  row: OwnedConversation["row"];
}) {
  if (row.startedAt === null) {
    return { spokenSeconds: 0, turns: [] };
  }

  const maxSeconds = row.minutes * SECONDS_PER_MINUTE + OVERTIME_SECONDS;

  return { spokenSeconds: Math.min(input.spokenSeconds, maxSeconds), turns: input.turns };
}

async function findReviewRun({
  input,
  reviewRunId,
  runs,
}: {
  input: ConversationReviewInput;
  reviewRunId: string | null;
  runs: ConversationReviewRuns;
}): Promise<{ runId: string; started: boolean }> {
  if (reviewRunId && !(await runs.failed(reviewRunId))) {
    return { runId: reviewRunId, started: false };
  }

  const runId = await runs.start(reviewRunId ? { ...input, replaces: reviewRunId } : input);
  return { runId, started: true };
}

async function waitForReview({
  runId,
  runs,
}: {
  runId: string;
  runs: ConversationReviewRuns;
}): Promise<{ outcome: ConversationReviewOutcome; runId: string }> {
  const outcome = await runs.outcome(runId);

  return outcome.status === "joined"
    ? { outcome: await runs.outcome(outcome.runId), runId: outcome.runId }
    : { outcome, runId };
}

async function runCompleteLanguageConversation({
  conversationId,
  input,
  runs,
}: {
  conversationId: string;
  input: LanguageConversationCompletionInput;
  runs: ConversationReviewRuns;
}): Promise<CompleteLanguageConversationResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const learner = toLearnerScope(session);
  const { userId } = learner;

  const owned = await findOwnedConversation({
    conversationId,
    organizationId: session.site?.organizationId,
    userId,
  });

  if (!owned || !isUuid(input.connectionId)) {
    return { status: "notFound" };
  }

  const reader = {
    fresh: true,
    language: owned.row.targetLanguage,
    learnerText: conversationLearnerText,
    userId,
  };

  if (owned.row.status === "completed") {
    return inLearnerScript(await finishConversationDay({ conversationId, input, learner }), reader);
  }

  const { spokenSeconds, turns } = readCallRun({ input, row: owned.row });

  const { runId, started } = await findReviewRun({
    input: {
      connectionId: input.connectionId,
      conversationId,
      spokenSeconds,
      timeZone: await getLearnerTimeZone({ timeZone: input.timeZone, userId }),
      turns,
      userId,
    },
    reviewRunId: owned.row.reviewRunId,
    runs,
  });

  const reviewed = await safeAsync(() => waitForReview({ runId, runs }));

  if (reviewed.error) {
    return { error: reviewed.error, status: "retryable" };
  }

  const { outcome } = reviewed.data;

  if (outcome.status === "joined") {
    return { status: "retryable" };
  }

  if (outcome.status !== "completed") {
    return { status: outcome.status };
  }

  noteFinishedMissions(outcome.onboardingFinished);
  const settledHere = started && reviewed.data.runId === runId && outcome.progress;

  if (settledHere && outcome.won) {
    const { chapterId, goalId } = owned.row;
    after(() => trackCallCanDos({ chapterId, conversationId, goalId, userId }));
  }

  return inLearnerScript(
    await finishConversationDay({ conversationId, input, learner, progress: outcome.progress }),
    reader,
  );
}

/** Names every mission the activity finished, whichever of its writes settled it. */
export function completeLanguageConversation(
  input: Parameters<typeof runCompleteLanguageConversation>[0],
) {
  return trackActivityMissions(() => runCompleteLanguageConversation(input));
}
