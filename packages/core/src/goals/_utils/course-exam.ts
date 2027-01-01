import "server-only";
import { db } from "@zoonk/db";
import { type ExamEntry } from "../../library/exams/exam-entries";
import { type ExamWithEntries, loadExamEntries } from "../../library/exams/load-exam-entries";

/** The exam a page is for, read in the page's language; null for every other course. */
export async function loadCourseExam(courseId: string): Promise<ExamWithEntries | null> {
  const course = await db.query.courses.findFirst({
    columns: { examId: true, language: true },
    where: { exam: { visibility: "public" }, id: courseId },
  });

  return course?.examId
    ? loadExamEntries({ examId: course.examId, language: course.language })
    : null;
}

/** The job, phase or paper a page's button names; null without one, or when the exam has none by that name. */
export function findNamedEntry({
  exam,
  job,
}: {
  exam: ExamWithEntries;
  job: string | null | undefined;
}): ExamEntry | null {
  return exam.entries.find((entry) => entry.name === job) ?? null;
}

/** An entry by its names in the goal's language, which its plan keeps the pick by; null when its notice there is another. */
export async function translateEntry({
  entry,
  exam,
  language,
}: {
  entry: ExamEntry;
  exam: ExamWithEntries;
  language: string;
}): Promise<ExamEntry | null> {
  const translated = await loadExamEntries({ examId: exam.id, language });

  const listOfNotice = ({ entries }: ExamWithEntries) =>
    entries.filter(({ reading }) => reading.roleKey === entry.reading.roleKey);

  const named = translated && listOfNotice(translated)[listOfNotice(exam).indexOf(entry)];
  return named && (!entry.pick || named.reading.id === entry.reading.id) ? named : null;
}

/** What a start with no name is for: all the exam's one notice says. Null when several were read, so the app asks. */
export function findOnlyEntry({ entries, name, readings }: ExamWithEntries): ExamEntry | null {
  const [reading, ...others] = readings;

  if (!reading || others.length > 0) {
    return null;
  }

  const [only, ...options] = entries;
  return only && options.length === 0 ? only : { name, pick: null, reading };
}
