import "server-only";
import { type TransactionClient, and, executeSql, sql } from "@zoonk/db";
import { awardCourseCertificates } from "../../certificates/_utils/award-course-certificate";
import { awardLanguageLevelCertificates } from "../../certificates/_utils/award-language-certificates";
import { loadExamWritingSkillIdsForLearner } from "../writing-skills";
import { type GoalPlan, type GoalPlanItem, loadGoalPlan } from "./goal-skill-graph";

export type LeftOutSkill = Pick<GoalPlan["skills"][number], "id" | "round">;

export type TestOutInput = {
  items: readonly GoalPlanItem[];
  knownSkillIds: ReadonlySet<string>;
  placedSkills?: readonly LeftOutSkill[];
};

function findTestOut({ items, knownSkillIds, placedSkills = [] }: TestOutInput) {
  const planned = new Set(items.flatMap((item) => item.skillIds));

  return {
    ids: items
      .filter(
        (item) =>
          item.status === "todo" &&
          item.skillIds.length > 0 &&
          item.skillIds.every((skillId) => knownSkillIds.has(skillId)),
      )
      .map((item) => item.id),
    leftOut: placedSkills.filter((skill) => knownSkillIds.has(skill.id) && !planned.has(skill.id)),
  };
}

async function insertTestedOutStandIns(
  tx: TransactionClient,
  {
    goalId,
    skills,
    testedOutAt,
  }: { goalId: string; skills: readonly LeftOutSkill[]; testedOutAt: Date },
): Promise<string[]> {
  const plan = await tx.orm.public.Plan.where({ goalId }).select("id").first();

  if (!plan) {
    return [];
  }

  const skillIds = skills.map((skill) => skill.id);

  const last = await tx.orm.public.PlanItem.where({ planId: plan.id })
    .orderBy((row) => row.position.desc())
    .select("position")
    .first();

  const planned = await tx.orm.public.PlanItem.where((row) =>
    and(row.planId.eq(plan.id), row.skillId.in(skillIds)),
  )
    .select("skillId")
    .all();

  const names = await tx.orm.public.Skill.where((row) => row.id.in(skillIds))
    .select("id", "name")
    .all();

  const plannedIds = new Set(planned.map((item) => item.skillId));
  const missing = skills.filter((skill) => !plannedIds.has(skill.id));

  if (missing.length === 0) {
    return [];
  }

  await executeSql(sql`UPDATE plans SET version = version + 1 WHERE id = ${plan.id}::uuid`, tx);
  const after = (last?.position ?? -1) + 1;
  const nameOf = new Map(names.map((skill) => [skill.id, skill.name]));

  const created = await tx.orm.public.PlanItem.select("id").createAll(
    missing.map((skill, index) => ({
      completedAt: testedOutAt,
      kind: "lesson" as const,
      planId: plan.id,
      position: after + index,
      skillId: skill.id,
      status: "testedOut" as const,
      titleSnapshot: nameOf.get(skill.id) ?? "",
    })),
  );

  return created.map((item) => item.id);
}

/** Caller must hold the marked learner's plans; returns only changed items and inserted stand-ins, in plan order. */
export async function testOutKnownPlanItems(
  tx: TransactionClient,
  {
    goalId,
    testedOutAt,

    ...input
  }: TestOutInput & { goalId: string; testedOutAt: Date; timeZone: string },
): Promise<{
  itemIds: string[];
  requestedItemIds: string[];
  sharedItemIds: string[];
  standInIds: string[];
}> {
  const goal = await tx.orm.public.Goal.where({ id: goalId }).firstOrThrow();

  const written = await loadExamWritingSkillIdsForLearner({
    skillIds: [...input.knownSkillIds],
    tx,
    userId: goal.userId,
  });

  const knownSkillIds = new Set(
    [...input.knownSkillIds].filter((skillId) => !written.has(skillId)),
  );

  const { ids, leftOut } = findTestOut({ ...input, knownSkillIds });

  const otherPlans =
    knownSkillIds.size > 0
      ? await tx.orm.public.Plan.where((row) =>
          row.goal.some((entry) =>
            and(entry.id.neq(goalId), entry.status.neq("archived"), entry.userId.eq(goal.userId)),
          ),
        ).all()
      : [];

  const others = await Promise.all(
    otherPlans.map((plan) => loadGoalPlan(plan.goalId, undefined, { tx })),
  );

  const sharedIds = findTestOut({ items: others.flatMap((plan) => plan.items), knownSkillIds }).ids;

  const allIds = [...ids, ...sharedIds];

  const updated =
    allIds.length > 0
      ? await tx.orm.public.PlanItem.where((row) =>
          and(
            row.id.in(allIds),
            row.plan.some((entry) => entry.goal.some((goalRow) => goalRow.userId.eq(goal.userId))),
            row.status.eq("todo"),
          ),
        )
          .select("id", "kind", "planId")
          .updateAll({ completedAt: testedOutAt, status: "testedOut" })
      : [];

  const standInIds =
    leftOut.length > 0
      ? await insertTestedOutStandIns(tx, { goalId, skills: leftOut, testedOutAt })
      : [];

  await awardLanguageLevelCertificates(tx, { finished: updated });
  await awardCourseCertificates(tx, { finished: updated });

  const changed = new Set(updated.map((item) => item.id));

  return {
    itemIds: ids.filter((id) => changed.has(id)),
    requestedItemIds: ids,
    sharedItemIds: sharedIds.filter((id) => changed.has(id)),
    standInIds,
  };
}
