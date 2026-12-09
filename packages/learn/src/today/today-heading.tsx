"use client";

import { useExtracted } from "next-intl";
import { PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { usePastDateText } from "../plan/plan-status-label";
import { type ExamOver, useTodayScreen } from "./today-context";

/** The exam's eve and its day have a notice of their own, which says the day. */
const LAST_COUNTED_DAY = 2;

/** An exam's last 30 days, the one line Today's title ever has. */
function ExamLine() {
  const t = useExtracted();
  const { next } = useTodayScreen().today;
  const exam = next.status === "set" ? next.exam : null;

  if (!exam || exam.daysLeft < LAST_COUNTED_DAY) {
    return null;
  }

  const values = { days: exam.daysLeft, exam: exam.name };

  return (
    <PageSubtitle>
      {exam.estimated
        ? t("{exam} in {days, plural, one {~# day} other {~# days}}", values)
        : t("{exam} in {days, plural, one {# day} other {# days}}", values)}
    </PageSubtitle>
  );
}

/** After the exam, why the bar asks to keep studying or archive the goal. */
function ExamOverLine({ lessons }: ExamOver) {
  const pastDateText = usePastDateText();
  return <PageSubtitle>{pastDateText({ isExam: true, lessons }).left}</PageSubtitle>;
}

export function TodayHeading() {
  const t = useExtracted();
  const { examOver } = useTodayScreen();

  return (
    <PageHeader>
      <PageHeaderContent className="w-full">
        <PageTitle>{t("Today")}</PageTitle>
        {examOver ? <ExamOverLine lessons={examOver.lessons} /> : <ExamLine />}
      </PageHeaderContent>
    </PageHeader>
  );
}
