import "server-only";
import { type Plan, db } from "@zoonk/db";
import { getTopicAreaId } from "../../learner/_utils/goal-plan-projection";
import {
  type GoalPlanItem,
  type GoalSkillNode,
  type loadGoalPlan,
} from "../../learner/_utils/goal-skill-graph";
import { readSurvivorOf } from "../../learner/_utils/plan-library-rows";
import { getSkillArea } from "../../plans/path/graph-areas";
import { parsePlanGraph, parsePlanSettings } from "../../plans/path/plan-state";

export type PlanReader = typeof loadGoalPlan;

export type MeasuredSkill = Pick<GoalSkillNode, "areaId" | "memberSkillIds"> & {
  section: string | null;
  skillId: string;
};

function getItemSkillSections({
  item,
  sections,
}: {
  item: GoalPlanItem;
  sections: ReadonlyMap<string, string>;
}): [string, string][] {
  const section = item.skillIds.map((id) => sections.get(id)).find(Boolean);
  return section ? item.skillIds.map((id) => [id, section]) : [];
}

export async function loadMeasuredSkills({
  goalId,
  readPlan,
  savedPlan,
}: {
  goalId: string;
  readPlan: PlanReader;
  savedPlan?: Pick<Plan, "graph" | "settings"> | null;
}) {
  const rowRead =
    savedPlan === undefined
      ? db.query.plans.findFirst({ columns: { graph: true, settings: true }, where: { goalId } })
      : Promise.resolve(savedPlan);

  const [plan, row, survivorOf] = await Promise.all([
    readPlan(goalId),
    rowRead,
    rowRead.then((loaded) =>
      readSurvivorOf(
        parsePlanGraph(loaded?.graph).skills.map((skill) => skill.skillId),
        savedPlan === undefined ? db : "shared",
      ),
    ),
  ]);

  const graph = parsePlanGraph(row?.graph);
  const { examChoices, examSubjects, skippedAreas } = parsePlanSettings(row?.settings);
  const skipped = new Set(skippedAreas);

  const graphSkills = graph.skills.filter(
    (skill) => !skill.extra && !skipped.has(getSkillArea(skill)),
  );

  const graphSections = new Map(
    graph.skills
      .filter((skill) => !skill.extra)
      .map((skill) => [survivorOf(skill.skillId), getSkillArea(skill)]),
  );

  const sectionOf = new Map([
    ...plan.items
      .toReversed()
      .flatMap((item) => getItemSkillSections({ item, sections: graphSections })),
    ...graphSections,
  ]);

  const skills: MeasuredSkill[] = plan.skills
    .filter((node) => !node.removed)
    .map((node) => ({
      areaId: node.areaId,
      memberSkillIds: node.memberSkillIds,
      section: sectionOf.get(node.id) ?? node.sectionTitle,
      skillId: node.id,
    }));

  const seen = new Set(skills.map((skill) => skill.skillId));

  for (const skill of graphSkills) {
    const skillId = survivorOf(skill.skillId);

    if (!seen.has(skillId)) {
      seen.add(skillId);

      skills.push({
        areaId: getTopicAreaId(skillId),
        memberSkillIds: [skillId],
        section: getSkillArea(skill),
        skillId,
      });
    }
  }

  return { graph, picks: { examChoices, examSubjects, skippedAreas }, plan, skills, survivorOf };
}
