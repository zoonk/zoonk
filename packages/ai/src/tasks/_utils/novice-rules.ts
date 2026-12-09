import { type CourseLevel } from "../curriculum/_utils/course-levels";

/**
 * Overview and beginner learners meet the subject for the first time, so their lessons show more and
 * ask less (`novice`). Scope and the size of an option (`newcomer`) stay the exam's when one is
 * given, since it decides which cases its candidates meet and how it asks them. A learner's own
 * class material sets its own rules.
 */
export function getNoviceVariants({
  exams,
  level,
  material,
}: {
  exams?: readonly unknown[];
  level: CourseLevel;
  material?: string;
}): { newcomer: boolean; novice: boolean } {
  const novice = (level === "overview" || level === "beginner") && !material;
  return { newcomer: novice && !exams?.length, novice };
}
