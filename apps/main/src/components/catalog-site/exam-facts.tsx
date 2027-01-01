import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { BanknoteIcon, CalendarIcon, LandmarkIcon, type LucideIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { readExamDay } from "./exam-day";
import { readExamPay } from "./exam-pay";

function ExamFact({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  /** Read aloud before a value that doesn't say what it is. */
  label?: string;
  value: string | null;
}) {
  return (
    value && (
      <li>
        <Icon aria-hidden="true" />
        <span>
          {label && <span className="sr-only">{`${label} `}</span>}
          {value}
        </span>
      </li>
    )
  );
}

/** What its job pays, when the exam is and who runs it, each only when the official notice says so. */
export async function ExamFacts({
  exam,
}: {
  exam: Pick<ExamPage, "board" | "examDate" | "examDateExpected" | "pay">;
}) {
  const [t, day, pay] = await Promise.all([
    getExtracted("marketing"),
    readExamDay(exam),
    readExamPay(exam),
  ]);

  if (!day && !exam.board && !pay) {
    return null;
  }

  return (
    <ul className="st-efacts">
      <ExamFact icon={BanknoteIcon} value={pay} />
      <ExamFact icon={CalendarIcon} label={t("Exam date")} value={day} />
      <ExamFact
        icon={LandmarkIcon}
        label={t({
          description: "Before the name of the organization that runs an exam.",
          message: "Run by",
        })}
        value={exam.board}
      />
    </ul>
  );
}
