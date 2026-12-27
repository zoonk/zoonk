import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { CalendarIcon, LandmarkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

/** When the exam is and who runs it, each only when the official notice says so. */
export async function ExamFacts({ exam }: { exam: ExamPage }) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), lang()]);

  const date =
    exam.examDate &&
    formatIsoDate({ isoDate: exam.examDate, locale, today: exam.examDate, year: "always" });

  if (!date && !exam.board) {
    return null;
  }

  return (
    <dl className="st-efacts">
      {date && (
        <div>
          <CalendarIcon aria-hidden="true" />
          <dt className="sr-only">{t("Exam date")}</dt>
          <dd>
            {exam.examDateExpected
              ? t({
                  description: "An exam's probable date, which its organizer can still move.",
                  message: "Expected {date}",
                  values: { date },
                })
              : date}
          </dd>
        </div>
      )}
      {exam.board && (
        <div>
          <LandmarkIcon aria-hidden="true" />
          <dt className="sr-only">
            {t({
              description: "Before the name of the organization that runs an exam.",
              message: "Run by",
            })}
          </dt>
          <dd>{exam.board}</dd>
        </div>
      )}
    </dl>
  );
}
