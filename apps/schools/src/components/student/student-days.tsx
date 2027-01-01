import { getStudentDays } from "@zoonk/core/schools/attendance/get-attendance";
import { readName } from "@zoonk/core/schools/places/read-name";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { DaysMissed } from "./days-missed";

/** The days of this term a student didn't come or came late, or that they came every day. */
export async function StudentDays({ personId }: { personId: string }) {
  const [t, locale, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getStudentDays({ personId }),
  ]);

  const { days, languages, term } =
    answer.status === "ready" ? answer.data : { days: [], languages: [], term: null };

  const isTaken = days.some(({ state }) => state !== "ahead" && state !== "notTaken");

  const missed = days.flatMap(({ date, state }) =>
    state === "away" || state === "late" ? [{ date, state }] : [],
  );

  const termName = term && readName({ language: locale, languages, name: term });

  if (missed.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          ground={isTaken ? "next" : "unwritten"}
          line={isTaken && termName}
          picture={getKindPicture(isTaken ? "nothing" : "classRecord")}
          title={
            isTaken
              ? t({
                  description:
                    "On a student's page, when they came every day of this term, and on time.",
                  message: "Here every day",
                })
              : t({
                  description: "Classes whose attendance nobody took yet.",
                  message: "No attendance yet",
                })
          }
        />
      </CoverShelf>
    );
  }

  return (
    <PageSection>
      {termName && <PageSectionTitle>{termName}</PageSectionTitle>}
      <DaysMissed days={missed} />
    </PageSection>
  );
}
