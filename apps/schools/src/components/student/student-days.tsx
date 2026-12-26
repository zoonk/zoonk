import { getFirstWeekday } from "@/lib/first-weekday";
import { getStudentDays } from "@zoonk/core/schools/attendance/get-attendance";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { DayCells } from "../class/day-cells";

/** This term's attendance in squares, a week to a column. */
export async function StudentDays({ personId }: { personId: string }) {
  const [t, locale, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getStudentDays({ personId }),
  ]);

  if (answer.status !== "ready" || answer.data.days.length === 0) {
    return null;
  }

  const { days } = answer.data;
  const count = (state: string) => days.filter((day) => day.state === state).length;
  const [away, late, here] = [count("away"), count("late"), count("here")];

  return (
    <PageSection className="gap-4">
      <PageSectionHeader>
        <PageSectionTitle>{t("Days at school")}</PageSectionTitle>
        <PageSectionDetail>
          {t({
            description: "A student's days this term.",
            message: "{away, number} away, {late, number} late",
            values: { away, late },
          })}
          <span className="sr-only">{t("{here, number} here", { here })}</span>
        </PageSectionDetail>
      </PageSectionHeader>
      <DayCells days={days} firstWeekday={getFirstWeekday(locale)} />
    </PageSection>
  );
}
