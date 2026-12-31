import { toQuery } from "./to-query";

/** The tests somebody gave, in any of their classes. */
export const OWN_TESTS_PATH = "/library/tests";

/** The questions there are, by grade and subject. */
export function getQuestionShelfPath({
  gradeKey,
  subjectKey,
}: { gradeKey?: string; subjectKey?: string } = {}) {
  return `/library/questions${toQuery({ grade: gradeKey, subject: subjectKey })}` as const;
}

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

type ForClass = {
  /** Where they came from in the class's calendar. */
  day?: string;
  /** Null for the whole class. */
  gradeKey?: string | null;
  itemId: string;
  slot?: number;
  /** The class's subject it was opened for. */
  subjectId?: string | null;
};

function toClassQuery({ day, gradeKey, slot, subjectId }: Omit<ForClass, "itemId">) {
  return toQuery({ class: subjectId, day, grade: gradeKey, slot });
}

/** A topic, for one of the classes that follow it. "Use it with 7B" puts it on the time they came from. */
export function getItemPath({ itemId, ...at }: ForClass) {
  return `/library/${itemId}${toClassQuery(at)}` as const;
}

export type ItemPiece = "activity" | "lesson" | "questions" | "sheet";

/** One thing that's ready for an item, to look at before it's used. */
export function getPiecePath({
  gradeKey,
  itemId,
  piece,
  planId,
  subjectId,
}: {
  /** For whoever looks at another grade than their classes'. */
  gradeKey?: string | null;
  itemId: string;
  piece: ItemPiece;
  /** A version other than the newest, such as one in another language. */
  planId?: string;
  subjectId?: string | null;
}) {
  return `/library/${itemId}/${piece}${toQuery({ class: subjectId, grade: gradeKey, plan: planId })}` as const;
}

/** A topic about to go on a class's calendar. It opens the topic, or only what it's called where a school has no library. */
export function getNewPlanPath({ itemId, ...at }: ForClass & { subjectId: string }) {
  return `/library/${itemId}/plan${toClassQuery(at)}` as const;
}

/** A class somebody planned. */
export function getPlanPath(planId: string) {
  return `/plans/${planId}` as const;
}

/** Giving a planned class, one step at a time. */
export function getTeachPath(planId: string) {
  return `/plans/${planId}/teach` as const;
}

type PlanSubject = { gradeKey?: string | null; subjectId?: string };

/** What a class is going to be taught, in one of its subjects. */
export function getClassPlanPath(classId: string, { gradeKey, subjectId }: PlanSubject = {}) {
  return `/classes/${classId}/plan${toQuery({ grade: gradeKey, subject: subjectId })}` as const;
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
export function getClassDaysPath(classId: string) {
  return `/classes/${classId}/plan/days` as const;
}

/** The plans waiting for whoever reads them before class. */
export const PLANS_TO_READ_PATH = "/plans/to-read";

/** A lesson of a course for teachers. */
export function getTrainingLessonPath({
  courseId,
  lessonId,
}: {
  courseId: string;
  lessonId: string;
}) {
  return `/library/training/${courseId}/${lessonId}` as const;
}

export function getLibraryPath(find?: string) {
  return `/library${toQuery({ find })}` as const;
}
