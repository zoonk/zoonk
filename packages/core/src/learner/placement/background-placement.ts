import "server-only";
import { createHash } from "node:crypto";
import { judgeBackgroundPlacement } from "@zoonk/ai/tasks/profile/background-placement";
import { type Goal, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import {
  type ProfileQuestionState,
  getStateProfileSteps,
  loadProfileQuestionState,
  savedProfileAnswer,
} from "../../profile/questions/_utils/profile-question-state";
import { PROFILE_CONTENT } from "../../profile/questions/profile-options";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { getPlacementPreparation } from "./_utils/placement-preparation";
import { isLevelNoneOpen, readBackgroundVerdict } from "./placement-contract";

const SOURCE_LENGTH = 16;

type Evidence = {
  job: string | null;
  studies: string[];
  workStatus: "neither" | "student" | "work" | "workAndStudy" | null;
};

/** A status alone ("I work", "I'm a student") or school with no subject names no field. */
function readBackgroundEvidence({
  locale,
  state,
}: {
  locale: string;
  state: ProfileQuestionState;
}): Evidence | null {
  if (state.profile?.memoryEnabled === false) {
    return null;
  }

  const work = savedProfileAnswer({ question: "work", state });
  const studied = savedProfileAnswer({ question: "studies", state });
  const labels = PROFILE_CONTENT[getSupportedLocaleFromLanguage(locale)].options.studies;

  const job = work.question === "work" && !work.answer.declined ? work.answer.job : null;
  const workStatus = work.question === "work" && !work.answer.declined ? work.answer.status : null;

  const studies =
    studied.question === "studies" && !studied.answer.declined
      ? studied.answer.studies.flatMap(({ field, subject }) => {
          if ((field === "school" || field === "other") && !subject) {
            return [];
          }

          const label = labels[field]?.label ?? field;
          return [subject ? `${label}: ${subject}` : label];
        })
      : [];

  return job || studies.length > 0 ? { job, studies, workStatus } : null;
}

function toGoalWords(goal: Pick<Goal, "details" | "title">): string {
  return getString(goal.details, "subject") ?? goal.title;
}

function getSource({
  evidence,
  goal,
}: {
  evidence: Evidence;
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

type Due = { evidence: Evidence; source: string } | { evidence: null; source: null };

/**
 * Once About you is behind the learner, their background is all setup will learn, so the verdict
 * is read then: before the placement step, which it decides.
 */
function readDue({ goal, state }: { goal: Goal; state: ProfileQuestionState }): Due | null {
  if (!isLevelNoneOpen(goal) || getStateProfileSteps({ goal, state }).length > 0) {
    return null;
  }

  const evidence = readBackgroundEvidence({ locale: goal.language, state });

  if (!evidence) {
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
    const current = await tx.goal.findUnique({ where: { id: goal.id } });
    const verdict = current ? readBackgroundVerdict(current.details) : null;

    if (!current || !isLevelNoneOpen(current) || verdict?.source === (due.source ?? undefined)) {
      return unchanged(false);
    }

    await tx.goal.update({
      data: {
        details: withVerdict(
          current.details,
          due.source === null ? null : { covers: null, source: due.source },
        ),
      },
      where: { id: goal.id },
    });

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
      const current = await tx.goal.findUnique({ include: { plan: true }, where: { id: goal.id } });

      if (!current || readBackgroundVerdict(current.details)?.source !== source) {
        return unchanged(false);
      }

      const details = withVerdict(current.details, { covers, source });
      await tx.goal.update({ data: { details }, where: { id: goal.id } });

      // Questions were skipped while "nothing yet" skipped placement, so they're written now.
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
export async function settleBackgroundPlacement(goalId: string): Promise<void> {
  const goal = await prisma.goal.findUnique({ where: { id: goalId } });
  const state = goal ? await loadProfileQuestionState({ userId: goal.userId }) : null;
  const due = goal && state ? readDue({ goal, state }) : null;

  if (!goal || !due || !(await claimCheck({ due, goal })) || !due.evidence) {
    return;
  }

  const verdict = await safeAsync(() =>
    judgeBackgroundPlacement({
      ...due.evidence,
      analytics: { contentScope: "personal", distinctId: goal.userId, goalId },
      goal: toGoalWords(goal),
      goalKind: goal.kind === "exam" ? "exam" : "learn",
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
