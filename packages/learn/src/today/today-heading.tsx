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
  const exam = next.exam ?? null;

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

/** `pictured` is Today drawn as a picture inside another page, whose title is that page's own. */
export function TodayHeading({ pictured = false }: { pictured?: boolean }) {
  const t = useExtracted();
  const { today } = useTodayScreen();

  return (
    <PageHeader>
      <PageHeaderContent className="w-full">
        <PageTitle as={pictured ? "p" : "h1"}>{t("Today")}</PageTitle>
        {today.examOver ? <ExamOverLine /> : <ExamLine />}
      </PageHeaderContent>
    </PageHeader>
  );
}
