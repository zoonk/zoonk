import { type CourseLevel } from "@zoonk/db";
import {
  type CourseBandNeed,
  type CourseOutlineNeed,
  type CurriculumScope,
  type GoalSkillRef,
  type GraphCourseScope,
  getGraphCourseScope,
  toExamSkillAreas,
} from "./curriculum-scope";
import { type GoalSkillGraph } from "./save-goal-skills";

export type GoalCourseNeed = {
  key: string;
  title: string;
  firstPhase: number;
  bands: (CourseBandNeed & { firstPhase: number })[];
};

type GraphSkill = GoalSkillGraph["skills"][number];

function toSkillRef({
  idsByKey,
  skill,
}: {
  idsByKey: Readonly<Record<string, string>>;
  skill: GraphSkill;
}): GoalSkillRef[] {
  const id = idsByKey[skill.key];

  return id
    ? [
        {
          area: skill.area,
          description: skill.description,
          id,
          key: skill.key,
          lessons: skill.estimatedLessons,
          name: skill.name,
        },
      ]
    : [];
}

function toBand({
  idsByKey,
  level,
  skills,
}: {
  idsByKey: Readonly<Record<string, string>>;
  level: CourseLevel;
  skills: readonly GraphSkill[];
}) {
  const bandSkills = skills.filter((skill) => skill.level === level);

  return {
    firstPhase: Math.min(...bandSkills.map((skill) => skill.phase)),
    level,
    skills: bandSkills.flatMap((skill) => toSkillRef({ idsByKey, skill })),
  };
}

/** A saved skill is outlined in its Library band, as later outlines do, whatever band the graph named. */
export function groupGoalCourseBands({
  graph,
  idsByKey,
  levels,
}: {
  graph: GoalSkillGraph;
  idsByKey: Readonly<Record<string, string>>;
  levels: Readonly<Record<string, CourseLevel>>;
}): GoalCourseNeed[] {
  const saved = graph.skills.map((skill) => ({
    ...skill,
    level: levels[idsByKey[skill.key] ?? ""] ?? skill.level,
  }));

  const courses = graph.courses.flatMap((course) => {
    const skills = saved.filter((skill) => skill.course === course.key);
    const courseLevels = [...new Set(skills.map((skill) => skill.level))];

    const bands = courseLevels
      .map((level) => toBand({ idsByKey, level, skills }))
      .filter((band) => band.skills.length > 0)
      .toSorted((a, b) => a.firstPhase - b.firstPhase);

    const [first] = bands;

    return first
      ? [{ bands, firstPhase: first.firstPhase, key: course.key, title: course.title }]
      : [];
  });

  return courses.toSorted((a, b) => a.firstPhase - b.firstPhase);
}

function mergePrivateBands(need: GoalCourseNeed): GoalCourseNeed {
  const [first] = need.bands;

  if (!first) {
    return need;
  }

  return { ...need, bands: [{ ...first, skills: need.bands.flatMap((band) => band.skills) }] };
}

export function orderGoalCourses(graph: GoalSkillGraph): (GraphCourseScope & { title: string })[] {
  const skills = [...graph.skills, ...(graph.extraSkills ?? [])];

  const courses = graph.courses.flatMap((course) => {
    const position = skills.findIndex((skill) => skill.course === course.key);

    return position === -1 ? [] : [{ course, position }];
  });

  return courses
    .toSorted((a, b) => a.position - b.position)
    .map(({ course }) => ({
      countrySpecific: course.countrySpecific,
      key: course.key,
      ...(course.practitioner !== undefined && { practitioner: course.practitioner }),
      title: course.title,
    }));
}

export function toGoalCourses({
  courseIdsByKey,
  graph,
  idsByKey,
  needs,
  scope,
  withToolChapters,
}: {
  courseIdsByKey: Readonly<Record<string, string>>;
  graph: GoalSkillGraph;
  idsByKey: Readonly<Record<string, string>>;
  needs: readonly GoalCourseNeed[];
  scope: CurriculumScope;
  withToolChapters: boolean;
}): CourseOutlineNeed[] {
  const areas = toExamSkillAreas({
    scope,
    skills: graph.skills.flatMap((skill) => {
      const skillId = idsByKey[skill.key];
      return skillId ? [{ area: skill.area, skillId }] : [];
    }),
  });

  return needs.flatMap((need) => {
    const courseId = courseIdsByKey[need.key];
    const bands = scope.ownerId ? mergePrivateBands(need).bands : need.bands;

    if (!courseId) {
      return [];
    }

    const course = graph.courses.find((candidate) => candidate.key === need.key);

    const courseScope = getGraphCourseScope({ course, scope });

    return [
      {
        bands: bands.map((band) => ({ ...band, withToolChapters })),
        courseId,
        scope: courseScope,
        ...areas,
      },
    ];
  });
}

export function keepNearCourseBands({
  nearSkillIds,
  needs,
}: {
  nearSkillIds: ReadonlySet<string>;
  needs: readonly GoalCourseNeed[];
}): GoalCourseNeed[] {
  return needs.flatMap((need) => {
    const bands = need.bands.filter((band) =>
      band.skills.some((skill) => nearSkillIds.has(skill.id)),
    );

    return bands.length > 0 ? [{ ...need, bands }] : [];
  });
}
