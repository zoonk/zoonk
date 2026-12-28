import "server-only";
import { getRequestPlatform } from "../analytics/request-platform";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { type RefusedUsage } from "../entitlements/contract";
import { type QuestionWritingClaim } from "../entitlements/question-writing";
import { type PlacementQuickFormat } from "../learner/placement/placement-quick-format";
import { needsPlus } from "./_utils/challenge-plus";
import { loadFightPreview } from "./_utils/fight-preview";
import { findOwnedChallenge } from "./_utils/owned-challenge";
import { type ChallengeQuestionWrite, FIGHT_QUESTIONS } from "./checkpoint-rules";
import { planStopQuestions } from "./stop-questions";

type ChallengeAnalytics = {
  distinctId: string;
  goalId: string;
  /** The company's hold the writing is on, which the run writing the questions ends. */
  holdId?: string;
  platform: AnalyticsPlatform | null;
};

type ChallengeQuestionsWrite = {
  analytics: ChallengeAnalytics;
  claim: QuestionWritingClaim;
  key: string;
  quickFormat: PlacementQuickFormat;
  writes: ChallengeQuestionWrite[];
};

type Refused = { decision: RefusedUsage; status: "refused" };
type NotOwned = { status: "notFound" } | { status: "unauthorized" };

/** On start, the caller must write writes in quickFormat, then start the challenge again. */
export type ChallengeQuestionsRequest =
  | NotOwned
  | Refused
  | { status: "plusRequired" }
  | { status: "ready" }
  | (ChallengeQuestionsWrite & { status: "start" });

export type UpcomingChallengeQuestionsRequest =
  | NotOwned
  | { status: "ready" }
  | {
      challenges: (ChallengeQuestionsWrite & { later: boolean; planItemId: string })[];
      status: "start";
    };

/** Learner POSTs only; claims what the writing costs and refuses a call gated by Plus. */
export async function requestChallengeQuestions({
  planItemId,
}: {
  planItemId: string;
}): Promise<ChallengeQuestionsRequest> {
  const owned = await findOwnedChallenge({ planItemId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { challenge } = owned;

  if (await needsPlus(challenge)) {
    return { status: "plusRequired" };
  }

  const preview = await loadFightPreview(challenge);

  if (!preview || preview.recordings) {
    return { status: "ready" };
  }

  return planStopQuestions({
    goal: challenge.goal,
    platform: await getRequestPlatform(),
    skillIds: preview.skillIds,
    target: FIGHT_QUESTIONS,
  });
}
