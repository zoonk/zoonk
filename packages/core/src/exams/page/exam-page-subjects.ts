import "server-only";
import { loadCourseExam } from "../../goals/_utils/course-exam";
import { type ExamPageSubject } from "./exam-page-contract";
import { toExamPage } from "./to-exam-page";

/** What the exam of an exam page tests, each choice's options included, for whatever writes the page. */
export async function listExamPageSubjects(
  courseId: string,
): Promise<{ part: string | null; subject: ExamPageSubject }[]> {
  const exam = await loadCourseExam(courseId);
  const parts = exam ? toExamPage({ now: new Date(), readings: exam.readings }).parts : [];

  return parts.flatMap((part) =>
    [...part.subjects, ...part.choices.flatMap((choice) => choice.options)].map((subject) => ({
      part: part.name,
      subject,
    })),
  );
}
