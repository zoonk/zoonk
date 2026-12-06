import {
  type ContentAudience,
  type Course,
  type CourseFormat,
  type CourseLevel,
  type Goal,
} from "@zoonk/db";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type CourseOutlineChapter, toCoursePlanGraph } from "../../goals/_utils/course-plan-graph";
import { getExamCourseSkills } from "../../goals/_utils/exam-course-skills";
import { readCourseStart } from "../../goals/course-start-details";
import { type PlanGraph } from "../../plans/planner/plan-state";
import { type CurriculumScope } from "./curriculum-scope";
import { type GoalSkillGraph } from "./save-goal-skills";

export type StartedCourse = {
  audience?: ContentAudience | null;
  country: string | null;
  id: string;
  ownerId: string | null;
  title: string;
};

export function pinGraphToCourse({
  course,
  graph,
}: {
  course: StartedCourse;
  graph: GoalSkillGraph;
}): GoalSkillGraph {
  const key = graph.courses[0]?.key ?? course.id;
  const levels = [...new Set<CourseLevel>(graph.courses.flatMap((item) => item.levels))];

  return {
    ...graph,
    courses: [
      {
        countrySpecific: Boolean(course.country),
        key,
        levels,
        ...(course.audience && { practitioner: true }),
        title: course.title,
      },
    ],
    ...(graph.extraSkills && {
      extraSkills: graph.extraSkills.map((skill) => ({ ...skill, course: key })),
    }),
    skills: graph.skills.map((skill) => ({ ...skill, course: key })),
  };
}

export function pinPlanGraphToCourse({
  chapters = [],
  course,
  graph,
}: {
  chapters?: readonly CourseOutlineChapter[];
  course: Pick<StartedCourse, "id" | "title"> & { format: CourseFormat };
  graph: PlanGraph;
}): PlanGraph {
  const skills = getExamCourseSkills({ course, examGraph: graph });

  const phaseIndexes = [...new Set(skills.map((skill) => skill.phase))].toSorted((a, b) => a - b);
  const phases = phaseIndexes.map((index) => graph.phases[index] ?? { milestone: null, name: "" });

  const pinned = skills
    .filter(
      (skill, index) => skills.findIndex((other) => other.skillId === skill.skillId) === index,
    )
    .map(({ area, lessons, name, outcome, phase, skillId, topics, weight }) => ({
      area: area || course.title,
      courseIds: [course.id],
      lessons,
      name,
      ...(outcome ? { outcome } : {}),
      phase: phaseIndexes.indexOf(phase),
      skillId,
      ...(topics ? { topics } : {}),
      weight,
    }));

  const outlined = toCoursePlanGraph({
    chapters,
    course: { ...course, language: "en" },
    examGraph: graph,
    startChapterId: null,
  });

  const present = new Set(pinned.map((skill) => skill.skillId));
  const areas = [...new Set(pinned.flatMap((skill) => skill.area ?? []))];

  const matches = matchAreasToSubjects({
    areas: outlined.skills.flatMap((skill) => skill.area ?? []),
    subjects: areas.map((name) => ({ name })),
  });

  const additions = outlined.skills.flatMap((skill) => {
    const area = areas[matches.get(skill.area ?? "") ?? -1];
    const anchor = pinned.find((item) => item.area === area);

    return !present.has(skill.skillId) && area && anchor
      ? [{ ...skill, area, phase: anchor.phase, weight: skill.weight ?? anchor.weight }]
      : [];
  });

  const firstInArea = new Set<string>();

  const withOutline = pinned.flatMap((skill) => {
    const area = skill.area ?? "";

    if (firstInArea.has(area)) {
      return [skill];
    }

    firstInArea.add(area);
    return [...additions.filter((item) => item.area === area), skill];
  });

  return {
    ...(graph.extraSkills && {
      extraSkills: graph.extraSkills.map((skill) => ({
        ...skill,
        phase: Math.max(0, phases.length - 1),
      })),
    }),
    phases: phases.map((phase) => ({ milestone: phase.milestone ?? "", name: phase.name })),
    skills: withOutline,
  };
}

export function getStartedCourseScope({
  course,
  goal,
}: {
  course: StartedCourse;
  goal: { language: string; targetLanguage: string | null };
}): CurriculumScope {
  return {
    audience: course.audience ?? null,
    country: course.country,
    generalGoal: course.ownerId ? null : course.title,
    language: goal.language,
    ownerId: course.ownerId,
    targetLanguage: goal.targetLanguage,
  };
}

export function toStartedCourseIds({
  course,
  graph,
}: {
  course: StartedCourse;
  graph: GoalSkillGraph;
}): Record<string, string> {
  return Object.fromEntries(graph.courses.map((item) => [item.key, course.id]));
}

export function toStartedCourse({
  audience,
  country,
  kind,
  course,
  details,
}: {
  audience?: ContentAudience | null;
  country: string | null;
  kind: Goal["kind"];
  course: Pick<Course, "audience" | "country" | "id" | "title" | "userId" | "visibility"> | null;
  details: Record<string, unknown>;
}): StartedCourse | null {
  if (
    !course ||
    course.audience !== (audience ?? null) ||
    (kind === "learn" && course.country !== country) ||
    !readCourseStart(details)
  ) {
    return null;
  }

  const ownerId = course.visibility === "private" ? course.userId : null;

  return {
    audience: course.audience,
    country: course.country,
    id: course.id,
    ownerId,
    title: course.title,
  };
}
