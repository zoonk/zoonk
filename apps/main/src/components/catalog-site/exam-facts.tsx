import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { keepDashes } from "@zoonk/utils/spaced-marks";
import {
  BanknoteIcon,
  BriefcaseIcon,
  CalendarIcon,
  LandmarkIcon,
  type LucideIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { readExamDay, readLastExam } from "./exam-day";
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

/**
 * What it's for, what that pays, when the exam is, or was last, and who runs it, each only when the
 * official notice says so.
 */
export async function ExamFacts({
  exam,
  job = null,
}: {
  exam: Pick<ExamPage, "board" | "examDate" | "examDateExpected" | "lastYear" | "pay">;
  /** What the exam is taken for, where nothing beside the facts says it. */
  job?: string | null;
}) {
  const [t, day, lastExam, pay] = await Promise.all([
    getExtracted("marketing"),
    readExamDay(exam),
    readLastExam(exam),
    readExamPay(exam),
  ]);

  if (!day && !lastExam && !exam.board && !pay && !job) {
    return null;
  }

  return (
    <ul className="st-efacts">
      <ExamFact icon={BriefcaseIcon} value={job && keepDashes(job)} />
      <ExamFact icon={BanknoteIcon} value={pay} />
      <ExamFact
        icon={CalendarIcon}
        label={day ? t("Exam date") : undefined}
        value={day ?? lastExam}
      />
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

/** An exam page's own facts, which open with its job when there's only one. */
export function ExamPageFacts({ exam }: { exam: ExamPage }) {
  const [only, ...others] = exam.jobs;
  return <ExamFacts exam={exam} job={only && others.length === 0 ? only.name : null} />;
}
