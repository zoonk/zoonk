import "server-only";
import { createHash } from "node:crypto";
import { judgeBackgroundPlacement } from "@zoonk/ai/tasks/profile/background-placement";
import { type Goal, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import {
  type ProfileQuestionState,
  getStateProfileSteps,
  loadProfileQuestionState,
  savedProfileAnswer,
} from "../../profile/questions/_utils/profile-question-state";
import { PROFILE_CONTENT } from "../../profile/questions/profile-options";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { isLevelNoneOpen, readBackgroundVerdict } from "./placement-contract";

const SOURCE_LENGTH = 16;

type Evidence = {
  job: string | null;
  studies: string[];
  workStatus: "neither" | "student" | "work" | "workAndStudy" | null;
};

/** A status alone ("I work", "I'm a student") or school names no field, so it can't cover a goal. */
export function readBackgroundEvidence({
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
          if (field === "school" || (field === "other" && !subject)) {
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

async function saveVerdict({
  covers,
  goalId,
  source,
}: {
  covers: boolean | null;
  goalId: string;
  source: string | null;
}): Promise<boolean> {
  const goal = await prisma.goal.findUnique({ where: { id: goalId } });

  if (!goal) {
    return false;
  }

  return writeLearnerChange(
    { goalIds: [goalId], planInputs: true, userId: goal.userId },
    async (tx) => {
      const [current, state] = await Promise.all([
        tx.goal.findUnique({ where: { id: goalId } }),
        loadProfileQuestionState({ client: tx, userId: goal.userId }),
      ]);

      const due = current ? readDue({ goal: current, state }) : null;

      if (!current || !due || due.source !== source) {
        return unchanged(false);
      }

      const { backgroundPlacement: _stale, ...details } = isJsonObject(current.details)
        ? current.details
        : {};

      await tx.goal.update({
        data: {
          details:
            covers === null ? details : { ...details, backgroundPlacement: { covers, source } },
        },
        where: { id: goalId },
      });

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

  if (!goal) {
    return;
  }

  const due = readDue({ goal, state: await loadProfileQuestionState({ userId: goal.userId }) });

  if (!due) {
    return;
  }

  const verdict = due.evidence
    ? await safeAsync(() =>
        judgeBackgroundPlacement({
          ...due.evidence,
          analytics: { contentScope: "personal", distinctId: goal.userId, goalId },
          goal: toGoalWords(goal),
          goalKind: goal.kind === "exam" ? "exam" : "learn",
          levelNote: getString(goal.details, "levelNote"),
        }),
      )
    : null;

  if (verdict?.error) {
    return;
  }

  const saved = await saveVerdict({
    covers: verdict?.data.data.covers ?? null,
    goalId,
    source: due.source,
  });

  if (saved) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
}
