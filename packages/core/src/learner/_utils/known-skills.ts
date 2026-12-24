import "server-only";
import { type TransactionClient, and, prisma } from "@zoonk/db";
import { announceSharedTestOuts } from "../../plans/announce-shared-test-outs";
import { announceTestedOutItems } from "../../plans/announce-tested-out-items";
import { unlessPlanConflict } from "../../plans/plan-conflict";
import { INFERRED_KNOWN_ANSWER } from "../answer-rating";
import { NEW_SKILL_MEMORY, reviewSkillMemory } from "../fsrs-scheduler";
import { loadExamWritingSkillIdsForLearner } from "../writing-skills";
import { type GoalPlanItem, loadGoalPlan } from "./goal-skill-graph";
import { type LeftOutSkill, testOutKnownPlanItems } from "./test-out-known-plan-items";
import { unchanged, writeLearnerChange } from "./write-learner-change";

/** Existing learned memory outranks inferred knowledge. A supplied transaction must already have marked the learner changed. */
export async function markSkillsKnown({
  knownAt,
  skillIds,
  timeZone,
  transaction,
  userId,
}: {
  knownAt: Date;
  skillIds: readonly string[];
  timeZone: string;
  transaction?: TransactionClient;
  userId: string;
}): Promise<void> {
  if (skillIds.length === 0) {
    return;
  }

  const memory = reviewSkillMemory({
    answer: INFERRED_KNOWN_ANSWER,
    memory: NEW_SKILL_MEMORY,
    reviewedAt: knownAt,
    timeZone,
  });

  const write = async (tx: TransactionClient) => {
    const written = await loadExamWritingSkillIdsForLearner({ skillIds, tx, userId });
    const objective = skillIds.filter((id) => !written.has(id));

    if (objective.length === 0) {
      return 0;
    }

    const created = await tx.orm.public.LearnerSkill.createAndCount(
      objective.map((skillId) => ({ ...memory, skillId, userId })),
      { onConflict: "skip" },
    );

    const updated = await tx.orm.public.LearnerSkill.where((row) =>
      and(row.reps.eq(0), row.skillId.in(objective), row.userId.eq(userId)),
    ).updateAndCount(memory);

    return created + updated;
  };

  if (transaction) {
    await write(transaction);
    return;
  }

  await writeLearnerChange({ planInputs: true, userId }, async (tx) =>
    (await write(tx)) === 0 ? unchanged(null) : null,
  );
}

/** Returns changed ids, the announcement's undoable plan change, lesson count, and resulting version; only todo items change. */
export async function markPlanItemsTestedOut({
  announceAlso = [],
  extraWrites,
  goalId,
  items,
  knownSkillIds,
  now,
  placedSkills = [],
  testedOutAt,
  timeZone,
}: {
  /** Items tested out before that were never announced, for the announcement to carry too. */
  announceAlso?: readonly string[];
  /** Other writes that must land with the announcement (see `announceTestedOutItems`). */
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  /** Today's blocks not started follow the re-plan (see `announceTestedOutItems`). */
  goalId: string;
  items: readonly GoalPlanItem[];
  knownSkillIds: ReadonlySet<string>;
  /** When the plan is planned again from: `testedOutAt`, unless a retry kept an earlier one. */
  now?: Date;
  placedSkills?: readonly LeftOutSkill[];
  testedOutAt: Date;
  timeZone: string;
}): Promise<{
  changeId: string | null;
  lessonsSkipped: number;
  planItemIds: string[];
  planVersion: number | null;
}> {
  const empty = { changeId: null, lessonsSkipped: 0, planItemIds: [], planVersion: null };

  const goal = await prisma.orm.public.Goal.where({ id: goalId }).first();

  if (!goal) {
    return empty;
  }

  const planItemIds =
    knownSkillIds.size > 0
      ? await writeLearnerChange({ planInputs: true, userId: goal.userId }, async (tx) => {
          const changed = await testOutKnownPlanItems(tx, {
            goalId,
            items,
            knownSkillIds,
            placedSkills,
            testedOutAt,
            timeZone,
          });

          const result = [...changed.requestedItemIds, ...changed.standInIds];

          return changed.itemIds.length === 0 &&
            changed.sharedItemIds.length === 0 &&
            changed.standInIds.length === 0
            ? unchanged(result)
            : result;
        })
      : [];

  const announced = [...new Set([...announceAlso, ...planItemIds])];

  await announceSharedTestOuts({
    goalId,
    now: now ?? testedOutAt,
    testedOutAt,
    userId: goal.userId,
  });

  if (announced.length === 0) {
    return empty;
  }

  const announce = () =>
    announceTestedOutItems({
      extraWrites,
      goalId,
      now: now ?? testedOutAt,
      planItemIds: announced,
      timeZone,
    });

  const announcement = extraWrites ? await announce() : await unlessPlanConflict(announce);

  return {
    changeId: announcement?.changeId ?? null,
    lessonsSkipped: announcement?.lessonsSkipped ?? planItemIds.length,
    planItemIds,
    planVersion: announcement?.planVersion ?? null,
  };
}

export async function loadPlanItemSkillIds({
  goalId,
  planItemIds,
}: {
  goalId: string;
  planItemIds: readonly string[];
}): Promise<string[]> {
  const ids = new Set(planItemIds);
  const { items } = await loadGoalPlan(goalId);

  return [...new Set(items.filter((item) => ids.has(item.id)).flatMap((item) => item.skillIds))];
}

/** Preserves real answers and other plans' retained test-outs; remaining assumed skills revert to New. */
export async function forgetAssumedSkills({
  skillIds,
  tx,
  userId,
}: {
  skillIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  if (skillIds.length === 0) {
    return;
  }

  const answered = await tx.orm.public.Attempt.where({ userId })
    .where((attempt) => attempt.skillId.in([...skillIds]))
    .select("skillId")
    .distinct("skillId")
    .all();

  const answeredIds = new Set(answered.map((attempt) => attempt.skillId));

  const retainedPlans = await tx.orm.public.Plan.where((row) =>
    and(
      row.goal.some((entry) => and(entry.status.neq("archived"), entry.userId.eq(userId))),
      row.items.some((entry) => entry.status.eq("testedOut")),
    ),
  ).all();

  const retained = await Promise.all(
    retainedPlans.map((plan) => loadGoalPlan(plan.goalId, undefined, { tx })),
  );

  const retainedSkillIds = new Set(
    retained.flatMap((plan) =>
      plan.items.flatMap((item) => (item.status === "testedOut" ? item.skillIds : [])),
    ),
  );

  await tx.orm.public.LearnerSkill.where((row) =>
    and(
      row.skillId.in(
        skillIds.filter((skillId) => !answeredIds.has(skillId) && !retainedSkillIds.has(skillId)),
      ),
      row.userId.eq(userId),
    ),
  ).updateAndCount(NEW_SKILL_MEMORY);
}
