import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { isSameList } from "@zoonk/utils/same-list";
import { type PlannedSkillGraph } from "./goal-plan-graph";
import { settleNoticeAreas } from "./settle-notice-areas";

export function settleGraph<Graph extends PlannedSkillGraph>({
  before,
  graph,
  outline,
}: {
  before: Graph;
  graph: Graph;
  outline: ExamOutline;
}): Graph {
  const skills = settleNoticeAreas({ before: before.skills, outline, skills: graph.skills });

  const extra = settleNoticeAreas({
    before: before.extraSkills ?? [],
    outline,
    skills: graph.extraSkills ?? [],
  });

  if (isSameList(graph.skills, skills) && isSameList(graph.extraSkills ?? [], extra)) {
    return graph;
  }

  const kept = new Set([...skills, ...extra].map((skill) => skill.key));

  const removeDroppedPrerequisites = (skill: (typeof skills)[number]) => ({
    ...skill,
    prerequisites: skill.prerequisites.filter((key) => kept.has(key)),
  });

  return {
    ...graph,
    skills: skills.map((skill) => removeDroppedPrerequisites(skill)),
    ...(graph.extraSkills && {
      extraSkills: extra.map((skill) => removeDroppedPrerequisites(skill)),
    }),
  };
}
