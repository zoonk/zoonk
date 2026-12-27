import {
  type LibrarySkill,
  type SkillGraphParams,
} from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { type PlannedSkillGraph } from "@zoonk/core/library/curriculum/goal-plan-graph";
import { type CourseLevel } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

/** Skills other exams use in a course, named by its title: the frame picks its own course keys. */
export type LibraryCourse = { courseTitle: string; skills: Omit<LibrarySkill, "course">[] };

export type SkillGraphCase = Omit<SkillGraphParams, "findLibrarySkills"> & {
  library?: LibraryCourse[];
  /** The graph written before the notice arrived, which the notice's missing subjects extend. */
  repairFrom?: PlannedSkillGraph;
};

/**
 * Library skills the graph must reuse and those it must not (another jurisdiction's law), the
 * courses it must have, each as the catalog titles accepted for one discipline, and for a narrow
 * goal, where its ask first appears and the path's honest size.
 */
export type SkillGraphExpected = {
  /**
   * A skill whose name or description holds one term of every group, reached within
   * `withinLessons` lessons of study (20 when unset).
   */
  ask?: { terms: string[][]; withinLessons?: number };
  coursesByArea?: Record<string, string[]>;
  /** Every skill whose name, description, key or course holds one term of every group sits at most at this band. */
  levels?: { atMost: CourseLevel; terms: string[][] }[];
  /** A skill the first skill lists as a prerequisite, whose name holds one term of every group. */
  firstSkillBuildsOn?: string[][];
  courses?: string[][];
  laterSubject?: string;
  /** Areas the graph must teach with at least one skill. */
  taughtAreas?: string[];
  maxHours?: number;
  /** Lessons in the first phase, the plan's first sets: an occasion's core, never its whole field. */
  maxPhaseOneLessons?: number;
  minHours?: number;
  noCourses?: string[];
  noSkillTerms?: string[];
  noReuse?: string[];
  /** The first skill that works a whole case of the ask (`outcome`) starts within this many lessons. */
  outcomeWithinLessons?: number;
  practitionerCourse?: boolean;
  reuse?: string[];
  /** Whether the plan reads its areas as subjects that don't build on each other, which take turns. */
  separateSubjects?: boolean;
  writtenOptionSection?: string;
};

function isSameCourse(first: string, second: string): boolean {
  const [a, b] = [normalizeString(first), normalizeString(second)];
  return a.includes(b) || b.includes(a);
}

/** The frame's course that a library course is, the way course identity would find it. */
export function toLibraryLookup(
  library: readonly LibraryCourse[],
): SkillGraphParams["findLibrarySkills"] {
  return async ({ courses }) => ({
    courseIdsByKey: {},
    courses: [],
    skills: library.flatMap(({ courseTitle, skills }) => {
      const course = courses.find((item) => isSameCourse(item.title, courseTitle));
      return course ? skills.map((skill) => ({ ...skill, course: course.key })) : [];
    }),
  });
}
