import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

/** The exam's next day in words, as its notice says it; null when no document names one. */
export async function readExamDay({
  examDate,
  examDateExpected,
}: Pick<ExamPage, "examDate" | "examDateExpected">): Promise<string | null> {
  if (!examDate) {
    return null;
  }

  const [t, locale] = await Promise.all([getExtracted("marketing"), lang()]);
  const date = formatIsoDate({ isoDate: examDate, locale, today: examDate, year: "always" });

  return examDateExpected
    ? t({
        description: "An exam's probable date, which its organizer can still move.",
        message: "Expected {date}",
        values: { date },
      })
    : date;
}

/** When it was last held, in words, for an exam with no day ahead. */
export async function readLastExam({
  lastYear,
}: Pick<ExamPage, "lastYear">): Promise<string | null> {
  if (lastYear === null) {
    return null;
  }

  const t = await getExtracted("marketing");

  return t({
    description:
      "Under an exam's name, when no date of its next one is known: the year it was last held. In Portuguese such an exam can also be a “concurso”.",
    message: "Last exam: {year}",
    values: { year: String(lastYear) },
  });
}
