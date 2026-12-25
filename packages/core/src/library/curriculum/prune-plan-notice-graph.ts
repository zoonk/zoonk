import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { loadSkillSurvivors } from "../../learner/_utils/update-learner-skill";
import { type PlanGraph } from "../../plans/path/plan-state";
import { loadSkillPrerequisites } from "../skills/skill-prerequisites";
import { findOutsideNoticeSkills } from "./prune-notice-skills";

export async function prunePlanNoticeGraph({
  db: client = db,
  graph,
  loadProtectedIds,
  subjects,
}: {
  db?: TransactionClient;
  graph: PlanGraph;
  loadProtectedIds?: () => Promise<ReadonlySet<string>>;
  subjects: Parameters<typeof findOutsideNoticeSkills>[0]["subjects"];
}): Promise<{ graph: PlanGraph; dropped: string[] }> {
  const skills = [...graph.skills, ...(graph.optionSkills ?? [])].filter((skill) => !skill.extra);

  if (skills.length === 0 || subjects.length === 0) {
    return { dropped: [], graph };
  }

  const keyed = skills.map((skill) => ({ ...skill, id: skill.skillId }));

  if (findOutsideNoticeSkills({ skills: keyed, subjects }).length === 0) {
    return { dropped: [], graph };
  }

  const ids = skills.map((skill) => skill.skillId);

  const [survivorOf, protectedIds] = await Promise.all([
    loadSkillSurvivors(ids, client),
    loadProtectedIds?.(),
  ]);

  const copies = Map.groupBy(ids, (id) => survivorOf(id));
  const prerequisites = await loadSkillPrerequisites([...copies.keys()], client);

  const dropped = findOutsideNoticeSkills({
    protectedIds: new Set(
      ids.filter((id) => protectedIds?.has(id) || protectedIds?.has(survivorOf(id))),
    ),
    skills: keyed.map((skill) => ({
      ...skill,
      prerequisites: prerequisites.get(survivorOf(skill.id))?.flatMap((id) => copies.get(id) ?? []),
    })),
    subjects,
  });

  if (dropped.length === 0) {
    return { dropped, graph };
  }

  const droppedIds = new Set(dropped);
  const keep = (skill: { skillId: string }) => !droppedIds.has(skill.skillId);

  const remaining = graph.skills.filter(keep);
  const remainingIds = new Set(remaining.map((skill) => skill.skillId));

  const options = graph.optionSkills
    ?.filter(keep)
    .map((skill) =>
      skill.after === null || remainingIds.has(skill.after)
        ? skill
        : {
            ...skill,
            after: remaining.findLast((item) => item.round <= skill.round)?.skillId ?? null,
          },
    );

  return {
    dropped,
    graph: { ...graph, ...(options && { optionSkills: options }), skills: remaining },
  };
}
