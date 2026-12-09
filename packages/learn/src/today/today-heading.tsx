"use client";

import { useExtracted } from "next-intl";
import { PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { useTodayScreen } from "./today-context";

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
function ExamOverLine() {
  const t = useExtracted();

  return (
    <PageSubtitle>{t("Your exam is over. Keep studying, or archive this goal?")}</PageSubtitle>
  );
}

export function TodayHeading() {
  const t = useExtracted();
  const { examOver } = useTodayScreen();

  return (
    <PageHeader>
      <PageHeaderContent className="w-full">
        <PageTitle>{t("Today")}</PageTitle>
        {examOver ? <ExamOverLine /> : <ExamLine />}
      </PageHeaderContent>
    </PageHeader>
  );
}
