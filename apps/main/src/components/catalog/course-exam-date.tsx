import { getIsoDayFormatter } from "@/lib/public/public-labels";
import { type CoursePlanExample } from "@zoonk/core/catalog/course-plan-example-contract";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { getExtracted, getFormatter } from "next-intl/server";
import { CourseExamCountdown } from "./course-exam-countdown";

/** The exam's days and the time left, as the facts under the course's title. */
export async function CourseExamDate({ exam }: { exam: NonNullable<CoursePlanExample["exam"]> }) {
  const [first] = exam.days;

  if (!first) {
    return null;
  }

  const t = await getExtracted();
  const format = await getFormatter();
  const formatDay = await getIsoDayFormatter(addIsoDays({ day: first, days: -exam.daysLeft }));
  const dates = format.list(exam.days.map(formatDay), { type: "conjunction" });

  return (
    <CourseExamCountdown
      dates={exam.estimated ? t("Exam around {dates}", { dates }) : t("Exam on {dates}", { dates })}
      days={exam.days}
      daysLeft={exam.daysLeft}
      estimated={exam.estimated}
      timeZone={exam.timeZone}
    />
  );
}
