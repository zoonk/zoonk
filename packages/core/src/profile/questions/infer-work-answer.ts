import "server-only";
import { type Filter, type Goal, db } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
  getMemoryCacheTag,
} from "../../cache/tags";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { isClassTest } from "../../view-models/onboarding/onboarding-steps";
import { loadProfileQuestionState } from "./_utils/profile-question-state";
import { writeProfileAnswer } from "./_utils/write-profile-answer";
import { type ProfileAnswerInput } from "./profile-question-contract";
import { MAX_PROFILE_JOB_LENGTH } from "./profile-question-rules";

type WorkAnswer = Extract<ProfileAnswerInput, { question: "work" }>;

/**
 * Only a work goal's role is a job the learner holds: a career change's "what you do now" may be
 * "student", and a language goal's role may be the job an interview is for.
 */
function readJob(goal: Pick<Goal, "details">): string | null {
  const details = isJsonObject(goal.details) ? goal.details : {};

  return details.purpose === "work"
    ? (getString(details, "role")?.trim().slice(0, MAX_PROFILE_JOB_LENGTH) ?? null) || null
    : null;
}

function inferWorkAnswer(goals: Pick<Goal, "details">[]): WorkAnswer | null {
  const studies = goals.some((goal) => isClassTest(isJsonObject(goal.details) ? goal.details : {}));
  const job = goals.map((goal) => readJob(goal)).find(Boolean) ?? null;

  if (!studies && !job) {
    return null;
  }

  if (!job) {
    return { answer: { declined: false, job, status: "student" }, question: "work" };
  }

  return {
    answer: { declined: false, job, status: studies ? "workAndStudy" : "work" },
    question: "work",
  };
}

/**
 * Saves the work answer the learner's goals already gave, so About you doesn't ask it again and
 * shows it ready to change. A learner's own answer, or a declined one, is never replaced.
 */
export async function saveWorkAnswerFromGoals({
  goalIds,
  userId,
}: {
  goalIds: string[];
  userId: string;
}): Promise<void> {
  if (goalIds.length === 0) {
    return;
  }

  const where = { id: { in: goalIds }, userId } satisfies Filter<"goals">;
  const known = await db.query.goals.findMany({ columns: { details: true }, where });

  if (!inferWorkAnswer(known)) {
    return;
  }

  const viewer = await getEntitlementViewer();

  const saved = await writeLearnerChange<{ checked: boolean } | null>({ userId }, async (tx) => {
    const [goals, state] = await Promise.all([
      tx.query.goals.findMany({ where }),
      loadProfileQuestionState({ client: tx, userId }),
    ]);

    const input = inferWorkAnswer(goals);
    const memoryEnabled = state.profile?.memoryEnabled ?? true;
    const answered = state.answers.some((answer) => answer.question === "work");

    if (!input || !memoryEnabled || answered || !goals[0]) {
      return unchanged(null);
    }

    const checked = await writeProfileAnswer({
      input,
      locale: getSupportedLocaleFromLanguage(goals[0].language),
      memoryEnabled,
      origin: "noticed",
      state,
      tx,
      userId,
      viewer,
    });

    return { checked };
  });

  if (saved) {
    revalidateCacheTags([
      getMemoryCacheTag(userId),
      getLearningProfileCacheTag(userId),
      getGoalsCacheTag(userId),
      getLearnerModelCacheTag(userId),
      ...(saved.checked ? [getAllowanceCacheTag(userId)] : []),
    ]);
  }
}
