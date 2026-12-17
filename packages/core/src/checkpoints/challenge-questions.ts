import "server-only";
import { getRequestPlatform } from "../analytics/request-platform";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { type RefusedUsage } from "../entitlements/contract";
import { type PlacementQuickFormat } from "../learner/placement/placement-quick-format";
import { needsPlus } from "./_utils/challenge-plus";
import { loadFightPreview } from "./_utils/fight-preview";
import { findOwnedChallenge } from "./_utils/owned-challenge";
import { type ChallengeQuestionWrite, FIGHT_QUESTIONS } from "./checkpoint-rules";
import { planStopQuestions } from "./stop-questions";

type ChallengeAnalytics = {
  distinctId: string;
  goalId: string;
  platform: AnalyticsPlatform | null;
};

type ChallengeQuestionsWrite = {
  key: string;
  later: boolean;
  planItemId: string;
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
  | (Omit<ChallengeQuestionsWrite, "later" | "planItemId"> & {
      analytics: ChallengeAnalytics;
      quickFormat: PlacementQuickFormat;
      status: "start";
    });

export type UpcomingChallengeQuestionsRequest =
  | NotOwned
  | Refused
  | { status: "ready" }
  | {
      analytics: ChallengeAnalytics;
      challenges: ChallengeQuestionsWrite[];
      quickFormat: PlacementQuickFormat;
      status: "start";
    };

/** Learner POSTs only; claims AI help once per fight and refuses a call gated by Plus. */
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
    targetId: planItemId,
  });
}
