import { type SkillGraphParams } from "../skill-graph-calls";

export function writesExamExtras({
  goalKind,
  hasMaterial,
  lessonBudget,
}: Pick<SkillGraphParams, "goalKind" | "hasMaterial" | "lessonBudget">): boolean {
  return goalKind === "exam" && !hasMaterial && !lessonBudget;
}

/** Only an exam's blueprint has topics for a skill to list, so no other graph is asked for them. */
export function listsBlueprintTopics({
  examBlueprint,
  goalKind,
}: Pick<SkillGraphParams, "examBlueprint" | "goalKind">): boolean {
  return goalKind === "exam" && (examBlueprint?.subjects.length ?? 0) > 0;
}
