import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type OnboardingDraft, prisma } from "@zoonk/db";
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
  ordered,
  userId,
}: {
  attempt?: number;
  draft: OnboardingDraft;
  edit: OnboardingDraftEdit;
  ordered: boolean;
  userId: string;
}): Promise<ReviseOnboardingDraftResult> {
  const understanding =
    draft.status === "understood" ? parseStoredUnderstanding(draft.understanding) : null;

  if (understanding?.status !== "goals" || (await findDraftGoalId(draft))) {
    return { status: "conflict" };
  }

  if (ordered && edit.field === "studyTime") {
    return { status: "invalid" };
  }

  if (edit.field === "targetDate") {
    if (ordered && understanding.goals[edit.goal]?.draft.kind !== "exam") {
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
    ? applyEdit({ attempt: attempt + 1, draft: current, edit, ordered, userId })
    : { status: "conflict" };
}

/**
 * Requires ownership; returns conflict during generation or after goal creation, and invalid for an
 * inapplicable edit. Expires no cache tag: rerendering /start would remount the card being fixed.
 */
async function reviseDraft({
  draftId,
  edit,
  ordered,
}: {
  draftId: string;
  edit: OnboardingDraftEdit;
  ordered: boolean;
}): Promise<ReviseOnboardingDraftResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const draft = await findOwnedDraft({ draftId, userId });

  return draft ? applyEdit({ draft, edit, ordered, userId }) : { status: "notFound" };
}

export function reviseOnboardingDraft(input: Omit<Parameters<typeof reviseDraft>[0], "ordered">) {
  return reviseDraft({ ...input, ordered: false });
}

export async function revisePathOnboardingDraft(input: {
  draftId: string;
  edit: PathOnboardingDraftEdit;
}) {
  const result = await reviseDraft({ ...input, ordered: true });
  return "draft" in result ? { ...result, draft: toPathDraftView(result.draft) } : result;
}
