import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { isSamePick } from "../../exams/choices/exam-choices";
import { type ExamEntry, listPickedEntries } from "../../library/exams/exam-entries";
import { findSharedReading } from "../../library/exams/exam-identity";
import { type ExamWithEntries, loadExamEntries } from "../../library/exams/load-exam-entries";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";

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

/**
 * An entry by its names in the goal's language, which its plan keeps the pick by. An option is the
 * one in the same place of the same notice. Null when the notice is gone.
 */
export async function translateEntry(
  { entry, examId, language }: { entry: ExamEntry; examId: string; language: string },
  client: TransactionClient = db,
): Promise<ExamEntry | null> {
  const { pick, reading } = entry;

  if (!pick) {
    const exam = await loadExamEntries({ examId, language }, client);
    return exam?.entries.find((named) => named.reading.roleKey === reading.roleKey) ?? null;
  }

  const blueprint = await findSharedReading(reading.id, client);

  if (!blueprint) {
    return null;
  }

  const translated = await toLearnerBlueprint({ blueprint, language }, client);
  const options = [reading, translated].map((read) => listPickedEntries(read));
  const place = options[0]?.findIndex((option) => option.pick && isSamePick(option.pick, pick));
  return options[1]?.[place ?? -1] ?? null;
}

/** What a start with no name is for: all the exam's one notice says. Null when several were read, so the app asks. */
export function findOnlyEntry({ entries, name, readings }: ExamWithEntries): ExamEntry | null {
  const [reading, ...others] = readings;

  if (!reading || others.length > 0) {
    return null;
  }

  const [only, ...options] = entries;
  return only && options.length === 0 ? only : { id: reading.roleKey, name, pick: null, reading };
}
