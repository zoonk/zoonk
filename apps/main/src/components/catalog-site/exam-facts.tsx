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

/**
 * What it's for, what that pays, when the exam is and who runs it, each only when the official notice
 * says so. With no day ahead, the year beside who runs it says which edition all of it is from.
 */
export async function ExamFacts({
  exam,
  job = null,
}: {
  exam: Pick<ExamPage, "board" | "examDate" | "examDateExpected" | "pay" | "year">;
  /** What the exam is taken for, where nothing beside the facts says it. */
  job?: string | null;
}) {
  const [t, day, pay] = await Promise.all([
    getExtracted("marketing"),
    readExamDay(exam),
    readExamPay(exam),
  ]);

  const organizer =
    exam.board && [exam.board, !day && exam.year].filter((fact) => Boolean(fact)).join(" · ");

  if (!day && !organizer && !pay && !job) {
    return null;
  }

  return (
    <ul className="st-efacts">
      <ExamFact icon={BriefcaseIcon} value={job && keepDashes(job)} />
      <ExamFact icon={BanknoteIcon} value={pay} />
      <ExamFact icon={CalendarIcon} label={t("Exam date")} value={day} />
      <ExamFact
        icon={LandmarkIcon}
        label={t({
          description: "Before the name of the organization that runs an exam.",
          message: "Run by",
        })}
        value={organizer}
      />
    </ul>
  );
}

/** An exam page's own facts, which open with its job when there's only one. */
export function ExamPageFacts({ exam }: { exam: ExamPage }) {
  const [only, ...others] = exam.jobs;
  return <ExamFacts exam={exam} job={only && others.length === 0 ? only.name : null} />;
}
