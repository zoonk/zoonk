import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type OnboardingDraft, and, jsonAt, not, prisma } from "@zoonk/db";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type UsageDecision } from "../../entitlements/contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { assertTargetDates } from "../../plans/target-date-range";
import { getLearnerSession } from "../../users/get-session";
import { findDraftGoalId, findOwnedDraft, toDraftView } from "./_utils/onboarding-draft";
import { toPathDraftView } from "./_utils/path-draft-view";
import { invalidateReleasedSetup, releaseInWrite } from "./_utils/release-setup";
import { reviseUnderstanding } from "./_utils/revise-understanding";
import { parseStoredUnderstanding } from "./_utils/stored-understanding";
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
    const current = await tx.orm.public.OnboardingDraft.where({ id: draft.id, userId }).first();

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

    const count = await tx.orm.public.OnboardingDraft.where((row, tools) =>
      and(
        not(jsonAt(tools, row.understanding).eq(revised)),
        row.id.eq(draft.id),
        row.status.eq("understood"),
        row.updatedAt.eq(draft.updatedAt),
        row.userId.eq(userId),
      ),
    ).updateAndCount({ understanding: revised });

    if (count > 0) {
      return true;
    }

    const same = await tx.orm.public.OnboardingDraft.where((row, tools) =>
      and(
        row.id.eq(draft.id),
        row.status.eq("understood"),
        jsonAt(tools, row.understanding).eq(revised),
        row.updatedAt.eq(draft.updatedAt),
        row.userId.eq(userId),
      ),
    ).first();

    return unchanged(Boolean(same));
  });

  const current = await prisma.orm.public.OnboardingDraft.where({ id: draft.id, userId }).first();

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
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const draft = await findOwnedDraft({
    draftId,
    organizationId: session.site?.organizationId,
    userId,
  });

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

  const { userId } = viewer;

  const result = await writeLearnerChange<UsageDecision | { status: "conflict" }>(
    { planInputs: true, userId },
    async (tx) => {
      const released = await releaseInWrite(tx, viewer, { draftId, goalIds }, "release");

      if (released.status === "replayed") {
        return unchanged({ status: "allowed" });
      }

      return released.status === "allowed" ? released : unchanged(released);
    },
  );

  if (result.status === "allowed") {
    invalidateReleasedSetup(userId);
  }

  return result;
}
