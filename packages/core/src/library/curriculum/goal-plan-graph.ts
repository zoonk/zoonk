import { type Goal } from "@zoonk/db";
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
  /** Named after its syllabus line until a model names it (`nameUncoveredTopicSkills`). */
  namedFromTopic?: boolean;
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

/** A new plan is laid out before its goal has its course, so the graph's own comes first. */
export function getPlanCourseId({
  goal,
  graph,
}: {
  goal: Pick<Goal, "primaryCourseId">;
  graph: PlanGraph;
}): string | null {
  return getSinglePlanCourseId(graph) ?? goal.primaryCourseId;
}

function mergeTopics(copies: readonly PlanGraphSkill[]): string[] | undefined {
  const listed = [...new Set(copies.flatMap((copy) => copy.topics ?? []))];

  if (listed.length > 0) {
    return listed;
  }

  return copies.every((copy) => copy.topics) ? [] : undefined;
}

type SkillCopy = PlanGraphSkill & { prerequisiteIds: string[] };

/** Each skill keeps the prerequisites its copies list ahead of themselves in the graph. */
function listNeeds(copies: readonly SkillCopy[]): Map<string, string[]> {
  const first = new Map<string, number>();
  copies.forEach((copy, index) => first.set(copy.skillId, first.get(copy.skillId) ?? index));

  const listed = copies.flatMap((copy, index) =>
    copy.prerequisiteIds
      .filter((id) => id !== copy.skillId && (first.get(id) ?? Infinity) < index)
      .map((id) => [copy.skillId, id] as const),
  );

  return new Map(
    [...first.keys()].map((skillId) => [
      skillId,
      [...new Set(listed.flatMap(([id, needed]) => (id === skillId ? [needed] : [])))],
    ]),
  );
}

/**
 * Copies the Library resolved to one skill are taught as one, after everything any copy builds on,
 * and what builds on them waits for it. A cycle the merge closes keeps the first copy's place.
 */
function orderMergedSkills(copies: readonly SkillCopy[]): { round: number; skillId: string }[] {
  const needs = listNeeds(copies);
  const rounds = new Map<string, number>();
  const remaining = [...needs.keys()];
  const ordered: { round: number; skillId: string }[] = [];

  while (remaining.length > 0) {
    const ready = remaining.findIndex((id) =>
      (needs.get(id) ?? []).every((need) => rounds.has(need)),
    );

    const [skillId = ""] = remaining.splice(Math.max(0, ready), 1);
    const own = copies.find((copy) => copy.skillId === skillId)?.round ?? 0;
    const reached = (needs.get(skillId) ?? []).map((need) => rounds.get(need) ?? 0);
    const round = Math.max(own, ...reached);

    rounds.set(skillId, round);
    ordered.push({ round, skillId });
  }

  return ordered;
}

function mergeDuplicateSkills(copies: readonly SkillCopy[]): PlanGraphSkill[] {
  return orderMergedSkills(copies).flatMap(({ round, skillId }) => {
    const same = copies.filter((other) => other.skillId === skillId);
    const [first] = same;

    if (!first) {
      return [];
    }

    const {
      outlined: _outlined,
      prerequisiteIds: _prerequisiteIds,
      topics: _topics,
      ...skill
    } = first;

    const courseIds = same.flatMap((other) => other.courseIds ?? []);
    const topics = mergeTopics(same);
    const outcome = same.some((other) => other.outcome);
    const outlined = same.every((other) => other.outlined);

    return [
      {
        ...skill,
        courseIds: [...new Set(courseIds)],
        ...(outcome ? { outcome } : {}),
        ...(outlined ? { outlined } : {}),
        round,
        ...(topics ? { topics } : {}),
      },
    ];
  });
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
