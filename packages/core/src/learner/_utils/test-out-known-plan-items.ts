import "server-only";
import { type TransactionClient, foundRow, matching, sql, tables } from "@zoonk/db";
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
  const plan = await tx.query.plans.findFirst({ columns: { id: true }, where: { goalId } });

  if (!plan) {
    return [];
  }

  const skillIds = skills.map((skill) => skill.id);

  const last = await tx.query.planItems.findFirst({
    columns: { position: true },
    orderBy: { position: "desc" },
    where: { planId: plan.id },
  });

  const planned = await tx.query.planItems.findMany({
    columns: { skillId: true },
    where: { planId: plan.id, skillId: { in: [...skillIds] } },
  });

  const names = await tx.query.skills.findMany({
    columns: { id: true, name: true },
    where: { id: { in: [...skillIds] } },
  });

  const plannedIds = new Set(planned.map((item) => item.skillId));
  const missing = skills.filter((skill) => !plannedIds.has(skill.id));

  if (missing.length === 0) {
    return [];
  }

  await tx.execute(sql`UPDATE plans SET version = version + 1 WHERE id = ${plan.id}::uuid`);
  const after = (last?.position ?? -1) + 1;
  const nameOf = new Map(names.map((skill) => [skill.id, skill.name]));

  const created = await tx
    .insert(tables.planItems)
    .values(
      missing.map((skill, index) => ({
        completedAt: testedOutAt,
        kind: "lesson" as const,
        planId: plan.id,
        position: after + index,
        skillId: skill.id,
        status: "testedOut" as const,
        titleSnapshot: nameOf.get(skill.id) ?? "",
      })),
    )
    .returning({ id: tables.planItems.id });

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
  const goal = foundRow(await tx.query.goals.findFirst({ where: { id: goalId } }));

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
      ? await tx.query.plans.findMany({
          where: { goal: { id: { ne: goalId }, status: { ne: "archived" }, userId: goal.userId } },
        })
      : [];

  const others = await Promise.all(
    otherPlans.map((plan) => loadGoalPlan(plan.goalId, undefined, { tx })),
  );

  const sharedIds = findTestOut({ items: others.flatMap((plan) => plan.items), knownSkillIds }).ids;

  const allIds = [...ids, ...sharedIds];

  const updated =
    allIds.length > 0
      ? await tx
          .update(tables.planItems)
          .set({ completedAt: testedOutAt, status: "testedOut" })
          .where(
            matching.planItems({
              id: { in: [...allIds] },
              plan: { goal: { userId: goal.userId } },
              status: "todo",
            }),
          )
          .returning({
            id: tables.planItems.id,
            kind: tables.planItems.kind,
            planId: tables.planItems.planId,
          })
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
