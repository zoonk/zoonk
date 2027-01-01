import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { CalendarIcon, LandmarkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { readExamDay } from "./exam-day";

/** When the exam is and who runs it, each only when the official notice says so. */
export async function ExamFacts({
  exam,
}: {
  exam: Pick<ExamPage, "board" | "examDate" | "examDateExpected">;
}) {
  const [t, day] = await Promise.all([getExtracted("marketing"), readExamDay(exam)]);

  if (!day && !exam.board) {
    return null;
  }

  return (
    <dl className="st-efacts">
      {day && (
        <div>
          <CalendarIcon aria-hidden="true" />
          <dt className="sr-only">{t("Exam date")}</dt>
          <dd>{day}</dd>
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
