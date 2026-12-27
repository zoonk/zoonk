import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { CalendarIcon, LandmarkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

/** When the exam is and who runs it, each only when the official notice says so. */
export async function ExamFacts({ exam }: { exam: ExamPage }) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), lang()]);

  if (!exam.examDate && !exam.board) {
    return null;
  }

  return (
    <dl className="st-efacts">
      {exam.examDate && (
        <div>
          <CalendarIcon aria-hidden="true" />
          <dt className="sr-only">{t("Exam date")}</dt>
          <dd>
            <time dateTime={exam.examDate}>
              {formatIsoDate({
                isoDate: exam.examDate,
                locale,
                today: exam.examDate,
                year: "always",
              })}
            </time>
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
