import "server-only";
import { type Exam, db } from "@zoonk/db";
import { listExamReadings } from "../../library/exams/find-exam-job";
import {
  type LearnerExamBlueprint,
  toLearnerBlueprint,
} from "../../library/exams/words/learner-exam";

/** An exam with what its notices were read for, each in one language. */
export type CourseExam = Pick<Exam, "country" | "id" | "name"> & {
  readings: LearnerExamBlueprint[];
};

/** Null when the exam was read for several jobs, phases or papers: nobody said which one yet. */
export function findOnlyReading({ readings }: CourseExam): LearnerExamBlueprint | null {
  const [only, ...others] = readings;
  return others.length === 0 ? (only ?? null) : null;
}

/** The exam a page is for, read in the page's language; null for every other course. */
export async function loadCourseExam(courseId: string): Promise<CourseExam | null> {
  const course = await db.query.courses.findFirst({
    columns: { language: true },
    where: { exam: { visibility: "public" }, id: courseId },
    with: { exam: { columns: { country: true, id: true, name: true } } },
  });

  if (!course?.exam) {
    return null;
  }

  const { exam, language } = course;
  const stored = await listExamReadings({ examId: exam.id, languages: [language] });

  const readings = await Promise.all(
    stored.map((blueprint) => toLearnerBlueprint({ blueprint, language })),
  );

  return { ...exam, name: readings[0]?.name ?? exam.name, readings };
}
