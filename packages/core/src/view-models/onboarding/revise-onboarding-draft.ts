import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type OnboardingDraft, db, jsonAt, matching, tables } from "@zoonk/db";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type UsageDecision } from "../../entitlements/contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { assertTargetDates } from "../../plans/target-date-range";
import { getLearnerSession } from "../../users/get-session";
import {
  findDraftGoalId,
  findOwnedDraft,
  parseStoredUnderstanding,
  toDraftView,
} from "./_utils/onboarding-draft";
import { toPathDraftView } from "./_utils/path-draft-view";
import { invalidateReleasedSetup, releaseInWrite } from "./_utils/release-setup";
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
    const current = await tx.query.onboardingDrafts.findFirst({ where: { id: draft.id, userId } });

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

    const count =
      (
        await tx
          .update(tables.onboardingDrafts)
          .set({ understanding: revised })
          .where(
            matching.onboardingDrafts({
              NOT: { RAW: (row) => jsonAt(row.understanding).eq(revised) },
              id: draft.id,
              status: "understood",
              updatedAt: { eq: draft.updatedAt },
              userId,
            }),
          )
      ).rowCount ?? 0;

    if (count > 0) {
      return true;
    }

    const same = await tx.query.onboardingDrafts.findFirst({
      where: {
        RAW: (row) => jsonAt(row.understanding).eq(revised),
        id: draft.id,
        status: "understood",
        updatedAt: { eq: draft.updatedAt },
        userId,
      },
    });

    return unchanged(Boolean(same));
  });

  const current = await db.query.onboardingDrafts.findFirst({ where: { id: draft.id, userId } });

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
