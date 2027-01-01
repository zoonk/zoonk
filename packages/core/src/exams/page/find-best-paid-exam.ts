import "server-only";
import { db, jsonAt } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { type ExamPage } from "./exam-page-contract";
import { getExamPage } from "./get-exam-page";
import { getMonthlyPay } from "./monthly-pay";

export type PaidExam = { exam: ExamPage; title: string };

function getMostPaid({ jobs, pay }: ExamPage): number {
  return Math.max(
    0,
    ...[pay, ...jobs.map((job) => job.pay)].map((item) => (item && getMonthlyPay(item)) ?? 0),
  );
}

/**
 * The public exam page whose notice states the highest monthly pay in this currency, for a page that
 * is about no exam in particular; null when none states one.
 */
export async function findBestPaidExam({
  currency,
  language,
}: {
  currency: string;
  language: string;
}): Promise<PaidExam | null> {
  "use cache";
  cacheLife("days");

  const courses = await db.query.courses.findMany({
    columns: { examId: true, id: true, language: true, title: true },
    where: {
      exam: {
        readings: {
          RAW: (row) => jsonAt(row.edition, ["pay", "jobs"]).contains([{ stated: { currency } }]),
        },
      },
      format: "exam",
      isPublished: true,
      language,
      visibility: "public",
    },
  });

  const pages = await Promise.all(
    courses.map(async (course) => ({ exam: await getExamPage(course), title: course.title })),
  );

  const [best = null] = pages
    .flatMap(({ exam, title }) => (exam && getMostPaid(exam) > 0 ? [{ exam, title }] : []))
    .toSorted((first, second) => getMostPaid(second.exam) - getMostPaid(first.exam));

  return best;
}
