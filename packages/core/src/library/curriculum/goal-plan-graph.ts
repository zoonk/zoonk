import { type PlanGraph, type PlanGraphSkill } from "../../plans/path/plan-state";
import { type GoalSkillGraph } from "./save-goal-skills";

export type PlannedSkillGraph = Omit<GoalSkillGraph, "extraSkills" | "skills"> & {
  courseOutline?: PlanGraph["courseOutline"];
  extraSkills?: PlannedSkill[];
  skills: PlannedSkill[];
};

type PlannedSkill = GoalSkillGraph["skills"][number] & {
  domain?: PlanGraphSkill["domain"];
  goalConnection?: string;
  outlined?: boolean;
  topicsUnknown?: boolean;
};

export function getSinglePlanCourseId({ skills, optionSkills = [] }: PlanGraph): string | null {
  const all = [...skills, ...optionSkills];
  const id = all[0]?.courseIds?.[0];

  return id && all.every(({ courseIds }) => courseIds?.length === 1 && courseIds[0] === id)
    ? id
    : null;
}

function mergeTopics(copies: readonly PlanGraphSkill[]): string[] | undefined {
  const listed = [...new Set(copies.flatMap((copy) => copy.topics ?? []))];

  if (listed.length > 0) {
    return listed;
  }

  return copies.every((copy) => copy.topics) ? [] : undefined;
}

type SkillCopy = PlanGraphSkill & { prerequisiteIds: string[] };

/**
 * Graph skills the Library resolved to one skill are taught at the copy that keeps the most of their
 * links in teaching order, the first on a tie, so a case study waits for the projects it builds on.
 */
function placeCopies(copies: readonly SkillCopy[]): SkillCopy[] {
  const bySkill = Map.groupBy(
    copies.map((copy, index) => ({ copy, index })),
    ({ copy }) => copy.skillId,
  );

  const placed = new Map(
    [...bySkill].map(([skillId, same]) => [skillId, Math.min(...same.map(({ index }) => index))]),
  );

  [...bySkill]
    .filter(([, same]) => same.length > 1)
    .forEach(([skillId, same]) => {
      const needs = new Set(same.flatMap(({ copy }) => copy.prerequisiteIds));
      needs.delete(skillId);

      const neededBy = new Set(
        copies
          .filter((copy) => copy.skillId !== skillId && copy.prerequisiteIds.includes(skillId))
          .map((copy) => copy.skillId),
      );

      const keeps = (at: number) =>
        [...needs].filter((id) => (placed.get(id) ?? Infinity) < at).length +
        [...neededBy].filter((id) => (placed.get(id) ?? -Infinity) > at).length;

      const first = placed.get(skillId) ?? 0;

      placed.set(
        skillId,
        same.reduce((best, { index }) => (keeps(index) > keeps(best) ? index : best), first),
      );
    });

  return [...placed.values()].toSorted((a, b) => a - b).flatMap((index) => copies[index] ?? []);
}

function mergeDuplicateSkills(copies: readonly SkillCopy[]): PlanGraphSkill[] {
  return placeCopies(copies).map(
    ({ outlined: _outlined, prerequisiteIds: _prerequisiteIds, topics: _topics, ...skill }) => {
      const same = copies.filter((other) => other.skillId === skill.skillId);
      const courseIds = [skill, ...same].flatMap((other) => other.courseIds ?? []);
      const topics = mergeTopics(same);
      const outcome = same.some((other) => other.outcome);
      const outlined = same.every((other) => other.outlined);

      return {
        ...skill,
        courseIds: [...new Set(courseIds)],
        ...(outcome ? { outcome } : {}),
        ...(outlined ? { outlined } : {}),
        ...(topics ? { topics } : {}),
      };
    },
  );
}

export function toGoalPlanGraph({
  courseIdsByKey,
  graph,
  idsByKey,
}: {
  courseIdsByKey: Readonly<Record<string, string>>;
  graph: PlannedSkillGraph;
  idsByKey: Readonly<Record<string, string>>;
}): PlanGraph {
  const courseTitles = new Map(graph.courses.map((course) => [course.key, course.title]));

  const toPlanSkills = (skills: readonly PlannedSkill[]) =>
    skills.flatMap((skill) => {
      const skillId = idsByKey[skill.key];
      const courseId = courseIdsByKey[skill.course];

      if (!skillId) {
        return [];
      }

      return [
        {
          area: skill.area || (courseTitles.get(skill.course) ?? null),
          courseIds: courseId ? [courseId] : [],
          ...(skill.domain && { domain: skill.domain }),
          ...(skill.goalConnection && { goalConnection: skill.goalConnection }),
          lessons: skill.estimatedLessons,
          name: skill.name,
          ...(skill.outcome ? { outcome: true } : {}),
          ...(skill.outlined ? { outlined: true } : {}),
          prerequisiteIds: skill.prerequisites.flatMap((key) => idsByKey[key] ?? []),
          round: Math.max(0, skill.phase - 1),
          skillId,
          ...(skill.subject && { subject: skill.subject }),
          topics: skill.topicsUnknown && skill.topics.length === 0 ? undefined : skill.topics,
          weight: skill.examWeight,
        },
      ];
    });

  const skills = mergeDuplicateSkills(toPlanSkills(graph.skills));
  const ids = new Set(skills.map((skill) => skill.skillId));

  const extras = mergeDuplicateSkills(toPlanSkills(graph.extraSkills ?? [])).filter(
    (skill) => !ids.has(skill.skillId),
  );

  return {
    ...(graph.courseOutline && { courseOutline: graph.courseOutline }),
    ...(extras.length > 0 && { extraSkills: extras }),
    skills,
  };
}
