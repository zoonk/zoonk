import { getStudentDays } from "@zoonk/core/schools/attendance/get-attendance";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { DaysMissed } from "./days-missed";

/** The days of this term a student didn't come or came late, each by its date, under what's said of the next ones. */
export async function StudentDays({
  children,
  personId,
}: {
  /** What can be said of the days ahead. */
  children?: React.ReactNode;
  personId: string;
}) {
  const [t, locale, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getStudentDays({ personId }),
  ]);

  const { days, languages, term } =
    answer.status === "ready" ? answer.data : { days: [], languages: [], term: null };

  const isTaken = days.some(({ state }) => state !== "ahead" && state !== "notTaken");

  return (
    <PageSection className="gap-6">
      {children}
      {isTaken && term && (
        <PageSectionTitle>{readName({ language: locale, languages, name: term })}</PageSectionTitle>
      )}
      {!isTaken && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "Classes whose attendance nobody took yet.",
            message: "No attendance yet",
          })}
        </p>
      )}
      {isTaken && (
        <DaysMissed
          days={days.flatMap(({ date, state }) =>
            state === "away" || state === "late" ? [{ date, state }] : [],
          )}
        />
      )}
    </PageSection>
  );
}
