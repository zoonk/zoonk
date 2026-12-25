import "server-only";
import { createHash } from "node:crypto";
import { judgeBackgroundPlacement } from "@zoonk/ai/tasks/profile/background-placement";
import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { claimAssistInWrite } from "../../entitlements/claim-usage";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import {
  type ProfileQuestionState,
  getStateProfileSteps,
  loadProfileQuestionState,
} from "../../profile/questions/_utils/profile-question-state";
import {
  type WorkAndStudies,
  readWorkAndStudies,
} from "../../profile/questions/_utils/work-and-studies";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { getPlacementPreparation } from "./_utils/placement-preparation";
import { isLevelNoneOpen, readBackgroundVerdict } from "./placement-contract";

const SOURCE_LENGTH = 16;

function toGoalWords(goal: Pick<Goal, "details" | "title">): string {
  return getString(goal.details, "subject") ?? goal.title;
}

function getSource({
  evidence,
  goal,
}: {
  evidence: WorkAndStudies;
  goal: Pick<Goal, "details" | "title">;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        evidence,
        goal: toGoalWords(goal),
        levelNote: getString(goal.details, "levelNote"),
      }),
    )
    .digest("hex")
    .slice(0, SOURCE_LENGTH);
}

type Due = { evidence: WorkAndStudies; source: string } | { evidence: null; source: null };

/**
 * Once About you is behind the learner, their background is all setup will learn, so the verdict
 * is read then: before the placement step, which it decides.
 */
function readDue({ goal, state }: { goal: Goal; state: ProfileQuestionState }): Due | null {
  if (!isLevelNoneOpen(goal) || getStateProfileSteps({ goal, state }).length > 0) {
    return null;
  }

  const evidence = readWorkAndStudies({ locale: goal.language, state });

  if (state.profile?.memoryEnabled === false || (!evidence.job && evidence.studies.length === 0)) {
    return readBackgroundVerdict(goal.details) ? { evidence: null, source: null } : null;
  }

  const source = getSource({ evidence, goal });
  return readBackgroundVerdict(goal.details)?.source === source ? null : { evidence, source };
}

function withVerdict(details: unknown, verdict: { covers: boolean | null; source: string } | null) {
  const { backgroundPlacement: _previous, ...rest } = isJsonObject(details) ? details : {};
  return verdict ? { ...rest, backgroundPlacement: verdict } : rest;
}

/**
 * Claims the check under its source before any model call, so a repeated or concurrent request
 * follows the first one, and a failed call isn't paid for again for the same background.
 */
async function claimCheck({ due, goal }: { due: Due; goal: Goal }): Promise<boolean> {
  return writeLearnerChange({ goalIds: [goal.id], userId: goal.userId }, async (tx) => {
    const current = await tx.query.goals.findFirst({ where: { id: goal.id } });
    const state = await loadProfileQuestionState({ client: tx, userId: goal.userId });

    if (!current || readDue({ goal: current, state })?.source !== due.source) {
      return unchanged(false);
    }

    if (due.source !== null) {
      const viewer = await getEntitlementViewerFor(goal.userId, tx);

      const usage = viewer
        ? await claimAssistInWrite({ subject: { goalId: goal.id }, transaction: tx, viewer })
        : null;

      if (usage?.status !== "allowed") {
        return unchanged(false);
      }
    }

    foundRow(
      await tx
        .update(tables.goals)
        .set({
          details: withVerdict(
            current.details,
            due.source === null ? null : { covers: null, source: due.source },
          ),
        })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );

    return due.source !== null;
  });
}

async function saveVerdict({
  covers,
  goal,
  source,
}: {
  covers: boolean;
  goal: Goal;
  source: string;
}): Promise<boolean> {
  return writeLearnerChange(
    { goalIds: [goal.id], planInputs: covers, userId: goal.userId },
    async (tx) => {
      const current = await tx.query.goals.findFirst({
        where: { id: goal.id },
        with: { plan: true },
      });

      if (!current || readBackgroundVerdict(current.details)?.source !== source) {
        return unchanged(false);
      }

      const state = await loadProfileQuestionState({ client: tx, userId: goal.userId });
      const withoutClaim = { ...current, details: withVerdict(current.details, null) };

      if (readDue({ goal: withoutClaim, state })?.source !== source) {
        return unchanged(false);
      }

      const details = withVerdict(current.details, { covers, source });

      foundRow(
        await tx
          .update(tables.goals)
          .set({ details })
          .where(eq(tables.goals.id, goal.id))
          .returning({ id: tables.goals.id }),
      );

      const preparation = covers
        ? await getPlacementPreparation({ goal: { ...current, details }, plan: current.plan, tx })
        : [];

      await oweFollowUps({ db: tx, followUps: preparation, userId: goal.userId });
      return true;
    },
  );
}

/**
 * A learner who says they know nothing yet but works or studies in the goal's field is offered
 * placement, which they can still decline. Read on the learner's own setup request, since the next
 * screen depends on it; a failed call leaves the goal as a beginner's.
 */
export async function settleExamBackgroundPlacement(goalId: string): Promise<void> {
  const goal = await db.query.goals.findFirst({ where: { id: goalId, kind: "exam" } });
  const state = goal ? await loadProfileQuestionState({ userId: goal.userId }) : null;
  const due = goal && state ? readDue({ goal, state }) : null;

  if (!goal || !due || !(await claimCheck({ due, goal })) || !due.evidence) {
    return;
  }

  revalidateCacheTags([getAllowanceCacheTag(goal.userId)]);

  const verdict = await safeAsync(() =>
    judgeBackgroundPlacement({
      ...due.evidence,
      analytics: { contentScope: "personal", distinctId: goal.userId, goalId },
      goal: toGoalWords(goal),
      goalKind: "exam",
      levelNote: getString(goal.details, "levelNote"),
    }),
  );

  if (
    verdict.data &&
    (await saveVerdict({ covers: verdict.data.data.covers, goal, source: due.source }))
  ) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
}
