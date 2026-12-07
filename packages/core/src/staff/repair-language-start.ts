import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { CEFR_LEVELS, type CefrLevel } from "@zoonk/utils/cefr";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { readLanguageAim } from "../language/aims/language-aims";
import { findBankRow, readBank } from "../language/level-test/_utils/level-test-bank";
import {
  type LevelTestPlanning,
  getLevelTestPlanning,
  saveLevelTestSkillLevels,
  withLevelTestPlanning,
} from "../language/level-test/_utils/level-test-planning";
import { readLevelTestProgress } from "../language/level-test/_utils/level-test-state";
import {
  readLevelTestAttempts,
  readLevelTestDetails,
} from "../language/level-test/read-level-test-summary";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { isPlanReady } from "../plans/_utils/apply-plan-change";
import { loadPlanAtToken } from "../plans/_utils/plan-token";
import { isPlanUnchanged } from "../plans/_utils/plan-unchanged";
import { computePlan } from "../plans/_utils/replan";
import { withPlanRetry } from "../plans/plan-conflict";
import { replanAfterPlacement } from "../plans/replan-after-placement";
import { getGoalRepairActor } from "./_utils/goal-repair-actor";

type StartFacts = { aim: string | null; placed: CefrLevel | null };

const NO_PLANNING: LevelTestPlanning = { planningStart: null, scores: {} };

export type LanguageStartRepairResult =
  | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
  | (StartFacts & { status: "applied" | "preview" | "unchanged" });

type LanguageGoal = Omit<Goal, "details"> & { details: JsonObject; targetLanguage: string };

async function findLanguageGoal(goalId: string, db: TransactionClient = prisma) {
  const goal = await db.goal.findFirst({
    where: { id: goalId, kind: "language", plan: { isNot: null }, status: "active" },
  });

  if (!goal?.targetLanguage) {
    return null;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  return { ...goal, details, targetLanguage: goal.targetLanguage };
}

/**
 * The placement a finished test's answers now give, for a test that saved none, such as one whose
 * listening was put off before tests cut short could place a plan.
 */
async function findOwedPlanning(
  goal: LanguageGoal,
  db: TransactionClient,
): Promise<LevelTestPlanning | null> {
  const { lastResult } = readLevelTestAttempts(goal);

  if (!lastResult?.attemptId || typeof readLevelTestDetails(goal).planningStart === "number") {
    return null;
  }

  const progress = readLevelTestProgress(goal, lastResult.attemptId);
  const pair = { language: goal.language, targetLanguage: goal.targetLanguage };
  const bank = readBank(await findBankRow(pair, db));

  if (!progress || !bank) {
    return null;
  }

  const planning = getLevelTestPlanning({
    input: { bank, progress, start: progress.start },
    level: goal.details.level,
    skipped: lastResult.levelsSkipped.at(-1),
  });

  return planning.planningStart === null
    ? null
    : { ...planning, scores: progress.scores ?? planning.scores };
}

function readStartFacts(details: JsonObject, planning: LevelTestPlanning | null): StartFacts {
  const placed = planning?.planningStart ?? null;

  return {
    aim: readLanguageAim(details),
    placed: placed === null ? null : (CEFR_LEVELS[placed] ?? null),
  };
}

async function wouldReplan({ details, goal }: { details: JsonObject; goal: LanguageGoal }) {
  const context = await loadPlanAtToken(goal.id, {
    goalChanges: { details },
    timeZone: getAnswerTimeZone({ goal }),
  });

  if (!context || !isPlanReady(context)) {
    return false;
  }

  const computed = await computePlan({ context, mode: "forced" });

  return computed.inputsKey !== context.plan.inputsKey || !isPlanUnchanged({ computed, context });
}

/** The goal as the repair left it, with the placement it saved; null when it's no longer active. */
async function savePlanning({ goalId, userId }: { goalId: string; userId: string }) {
  return writeLearnerChange<
    { goal: LanguageGoal; planning: LevelTestPlanning },
    { goal: LanguageGoal; planning: null } | null
  >({ goalIds: [goalId], planInputs: true, userId }, async (tx) => {
    const goal = await findLanguageGoal(goalId, tx);
    const planning = goal ? await findOwedPlanning(goal, tx) : null;

    if (!goal || !planning) {
      return unchanged(goal ? { goal, planning: null } : null);
    }

    const details = withLevelTestPlanning(goal.details, planning);
    await tx.goal.update({ data: { details }, where: { id: goal.id } });

    await saveLevelTestSkillLevels(tx, {
      keepSaved: true,
      language: goal.targetLanguage,
      planning,
      userId: goal.userId,
    });

    return { goal: { ...goal, details }, planning };
  });
}

/**
 * Lays out again where an active language goal's plan starts and what it aims for, for a release
 * repair by a staff login: a finished test that saved no placement, such as one whose listening was
 * put off, gets the one its answers give. Finished lessons stay. A preview writes nothing; applying
 * needs the repair scope.
 */
export async function repairLanguageStart({
  apply,
  goalId,
}: {
  apply: boolean;
  goalId: string;
}): Promise<LanguageStartRepairResult> {
  const { actor, audit } = await getGoalRepairActor({
    apply,
    event: "staff.language-start-repair",
    goalId,
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const goal = await findLanguageGoal(goalId);

  if (!goal) {
    return { status: "notFound" };
  }

  const planning = await findOwedPlanning(goal, prisma);
  const details = withLevelTestPlanning(goal.details, planning ?? NO_PLANNING);
  const facts = readStartFacts(details, planning);
  const owed = planning !== null || (await wouldReplan({ details, goal }));

  if (!owed) {
    return { ...facts, status: "unchanged" };
  }

  if (!apply) {
    audit({ learnerId: goal.userId, ...facts, status: "preview" });
    return { ...facts, status: "preview" };
  }

  const saved = await savePlanning({ goalId, userId: goal.userId });

  if (!saved) {
    return { status: "notFound" };
  }

  await withPlanRetry(() =>
    replanAfterPlacement({ goalId, now: new Date(), timeZone: getAnswerTimeZone({ goal }) }),
  );

  const applied = readStartFacts(saved.goal.details, saved.planning);

  audit({ learnerId: goal.userId, ...applied, status: "applied" });
  revalidateCacheTags([getGoalsCacheTag(goal.userId), getLearnerModelCacheTag(goal.userId)]);

  return { ...applied, status: "applied" };
}
