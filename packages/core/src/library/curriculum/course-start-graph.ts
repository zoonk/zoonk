import { type ContentAudience, type Course, type CourseLevel, type Goal } from "@zoonk/db";
import { readCourseStart } from "../../goals/course-start-details";
import { type CourseReaders, toCourseReaders } from "../private-to";
import { type CurriculumScope } from "./curriculum-scope";
import { type GoalSkillGraph } from "./save-goal-skills";

export type StartedCourse = {
  audience?: ContentAudience | null;
  country: string | null;
  id: string;
  ownerId: string | null;
  teamId: string | null;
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
    teamId: course.teamId,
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
  course: (Pick<Course, "audience" | "country" | "id" | "title"> & CourseReaders) | null;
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

  return {
    audience: course.audience,
    country: course.country,
    id: course.id,
    title: course.title,
    ...toCourseReaders(course),
  };
}
