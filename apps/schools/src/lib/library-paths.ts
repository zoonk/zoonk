import { type ForClass, type PlanSubject } from "./school-paths";
import { toQuery } from "./to-query";

/** Every subject but theirs. */
export const OTHER_SUBJECTS_PATH = "/library/subjects";

/** What a teacher planned or made: plans, tests, and lessons of their own. */
export const OWN_LIBRARY_PATH = "/library/yours";

/** A subject's year for a grade. */
export function getSubjectShelfPath({
  gradeKey,
  subjectKey,
}: {
  gradeKey?: string;
  subjectKey: string;
}) {
  return `/library/subjects/${encodeURIComponent(subjectKey)}${toQuery({ grade: gradeKey })}` as const;
}

/** Something else for a class than what comes next: a topic they look for, or their own words. */
export function getAnotherTopicPath({
  classId,
  find,
  ...at
}: Omit<ForClass, "itemId"> & { classId: string; find?: string }) {
  const { day, gradeKey, slot, subjectId } = at;
  return `/classes/${classId}/plan/another${toQuery({ class: subjectId, day, find, grade: gradeKey, slot })}` as const;
}

/** Everything a class had, day by day, with the photos of its board. */
export function getClassDaysPath(classId: string, { gradeKey, subjectId }: PlanSubject = {}) {
  return `/classes/${classId}/plan/days${toQuery({ grade: gradeKey, subject: subjectId })}` as const;
}

/** Every topic of a class's year, in one of its subjects. */
export function getClassYearPath(classId: string, { gradeKey, subjectId }: PlanSubject = {}) {
  return `/classes/${classId}/plan/year${toQuery({ grade: gradeKey, subject: subjectId })}` as const;
}

/** The plans waiting for whoever reads them before class. */
export const PLANS_TO_READ_PATH = "/plans/to-read";
