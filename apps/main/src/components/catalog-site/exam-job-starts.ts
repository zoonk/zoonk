import { type ExamPage, MAX_JOB_STARTS } from "@zoonk/core/exams/page/exam-page-contract";
import { readExamDay } from "./exam-day";
import { readExamPay } from "./exam-pay";

/** One of an exam's jobs, phases or papers as its button says it, with what only it says: its day, its pay. */
export type ExamJobStart = { day: string | null; id: string; name: string; pay: string | null };

/** None for an exam that is one, or with more than the first screen holds, whose one start asks which. */
export async function readExamJobStarts(exam: ExamPage | null): Promise<ExamJobStart[]> {
  return !exam || exam.jobs.length > MAX_JOB_STARTS
    ? []
    : Promise.all(
        exam.jobs.map(async (job) => ({
          day: exam.examDate ? null : await readExamDay(job),
          id: job.id,
          name: job.name,
          pay: exam.pay ? null : await readExamPay(job),
        })),
      );
}
