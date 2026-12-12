import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type OnboardingDraft, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { after } from "next/server";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
} from "../../cache/tags";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { evaluateUsage } from "../../entitlements/_utils/evaluate-usage";
import { countUsage } from "../../entitlements/_utils/usage-counts";
import { type UsageDecision } from "../../entitlements/contract";
import { saveMetadataInTransaction } from "../../goals/_utils/goal-metadata";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { assertTargetDates } from "../../plans/target-date-range";
import { getSession } from "../../users/get-session";
import {
  findDraftGoalId,
  findOwnedDraft,
  parseStoredUnderstanding,
  toDraftView,
} from "./_utils/onboarding-draft";
import { toPathDraftView } from "./_utils/path-draft-view";
import { reviseUnderstanding } from "./_utils/revise-understanding";
import { getLearnerToday } from "./_utils/understanding-view";
import { type OnboardingDraftView } from "./onboarding-contract";
import {
  type OnboardingDraftEdit,
  type PathOnboardingDraftEdit,
} from "./onboarding-draft-edit-contract";

export type ReviseOnboardingDraftResult =
  | { draft: OnboardingDraftView; status: "revised" }
  | { status: "conflict" | "invalid" | "notFound" | "unauthorized" };

/** Retry a concurrent edit against the newly saved card so quick fixes cannot overwrite each other. */
const MAX_ATTEMPTS = 2;

/** `userId` is the signed-in learner's: a draft a guest link moved to another account is no longer theirs to edit. */
async function applyEdit({
  attempt = 1,
  draft,
  edit,
  userId,
}: {
  attempt?: number;
  draft: OnboardingDraft;
  edit: OnboardingDraftEdit;
  userId: string;
}): Promise<ReviseOnboardingDraftResult> {
  const understanding =
    draft.status === "understood" ? parseStoredUnderstanding(draft.understanding) : null;

  if (understanding?.status !== "goals" || (await findDraftGoalId(draft))) {
    return { status: "conflict" };
  }

  if (edit.field === "targetDate") {
    if (understanding.goals[edit.goal]?.draft.kind !== "exam") {
      return { status: "invalid" };
    }

    assertTargetDates({
      targets: [{ path: ["value"], targetDate: edit.value }],
      today: getLearnerToday(draft.timeZone),
    });
  }

  const revised = await reviseUnderstanding({ edit, understanding });

  if (!revised) {
    return { status: "invalid" };
  }

  // Save against the version read so concurrent fixes cannot undo each other.
  const saved = await writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.onboardingDraft.findFirst({ where: { id: draft.id, userId } });

    if (
      !current ||
      current.updatedAt.getTime() !== draft.updatedAt.getTime() ||
      !isDeepStrictEqual(current.understanding, draft.understanding)
    ) {
      return unchanged(false);
    }

    if (await findDraftGoalId(draft, tx)) {
      return unchanged(false);
    }

    const { count } = await tx.onboardingDraft.updateMany({
      data: { understanding: revised },
      where: {
        NOT: { understanding: { equals: revised } },
        id: draft.id,
        status: "understood",
        updatedAt: draft.updatedAt,
        userId,
      },
    });

    if (count > 0) {
      return true;
    }

    const same = await tx.onboardingDraft.findFirst({
      where: {
        id: draft.id,
        status: "understood",
        understanding: { equals: revised },
        updatedAt: draft.updatedAt,
        userId,
      },
    });

    return unchanged(Boolean(same));
  });

  const current = await prisma.onboardingDraft.findFirst({ where: { id: draft.id, userId } });

  if (!current) {
    return { status: "notFound" };
  }

  if (saved) {
    return { draft: await toDraftView({ draft: current, goalId: null }), status: "revised" };
  }

  return attempt < MAX_ATTEMPTS
    ? applyEdit({ attempt: attempt + 1, draft: current, edit, userId })
    : { status: "conflict" };
}

/**
 * Requires ownership; returns conflict during generation or after goal creation, and invalid for an
 * inapplicable edit. Expires no cache tag: rerendering /start would remount the card being fixed.
 */
async function reviseDraft({
  draftId,
  edit,
}: {
  draftId: string;
  edit: OnboardingDraftEdit;
}): Promise<ReviseOnboardingDraftResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const draft = await findOwnedDraft({ draftId, userId });

  return draft ? applyEdit({ draft, edit, userId }) : { status: "notFound" };
}

export async function revisePathOnboardingDraft(input: {
  draftId: string;
  edit: PathOnboardingDraftEdit;
}) {
  const result = await reviseDraft({ ...input });
  return "draft" in result ? { ...result, draft: toPathDraftView(result.draft) } : result;
}

/** Replacing a confirmed card frees active places, never past usage. Keep the whole setup when a replacement cannot start. */
export async function releaseConfirmedSetup({
  draftId,
  goalIds,
}: {
  draftId: string;
  goalIds: string[];
}) {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" } as const;
  }

  const { userId, tier } = viewer;

  const result = await writeLearnerChange<UsageDecision | { status: "conflict" }>(
    { planInputs: true, userId },
    async (tx) => {
      const draft = await tx.onboardingDraft.findFirst({ where: { id: draftId, userId } });

      if (!draft || !isJsonObject(draft.understanding)) {
        return unchanged({ status: "conflict" });
      }

      const goals = await tx.goal.findMany({
        where: {
          details: { equals: draftId, path: ["onboardingId"] },
          status: { not: "archived" },
          userId,
        },
      });

      // A lost response can be replayed only for the whole set released from this version of the card.
      const releasedGoalIds = goalIds.toSorted();

      if (goals.length === 0) {
        const replay = isDeepStrictEqual(draft.understanding.releasedGoalIds, releasedGoalIds);
        return unchanged({ status: replay ? "allowed" : "conflict" });
      }

      if (
        goals.length !== goalIds.length ||
        goals.some(
          (goal) => goal.planRevealedAt || goal.status !== "active" || !goalIds.includes(goal.id),
        )
      ) {
        return unchanged({ status: "conflict" });
      }

      const now = new Date();
      const counts = await countUsage({ client: tx, kind: "goal", now, userId });

      const decision = evaluateUsage({
        costMicros: 0,
        counts: { ...counts, activeGoals: counts.activeGoals - goals.length },
        generated: false,
        kind: "goal",
        now,
        tier,
      });

      if (decision.status !== "allowed") {
        return unchanged(decision);
      }

      await Promise.all(
        goals.map((goal) =>
          saveMetadataInTransaction(tx, { goal, input: { status: "archived" }, userId }),
        ),
      );

      await tx.onboardingDraft.update({
        data: { understanding: { ...draft.understanding, releasedGoalIds } },
        where: { id: draftId, userId },
      });

      return decision;
    },
  );

  if (result.status === "allowed") {
    // A refresh in the action response remounts the confirmed card during the edit.
    after(() =>
      revalidateCacheTags([
        getGoalsCacheTag(userId),
        getLearningProfileCacheTag(userId),
        getLearnerModelCacheTag(userId),
      ]),
    );
  }

  return result;
}
