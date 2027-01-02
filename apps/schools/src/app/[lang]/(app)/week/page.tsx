import { SignInGate } from "@/components/app/sign-in-gate";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { PrintWeek } from "@/components/week/print-week";
import { WeekScreen } from "@/components/week/week-screen";
import { WeekSteps } from "@/components/week/week-steps";
import { getFirstWeekday } from "@/lib/first-weekday";
import { readDay } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getWeekPath } from "@/lib/school-paths";
import { getAccount } from "@/lib/signed-in-person";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getWeek } from "@zoonk/core/schools/teaching/get-week";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = Pick<PageProps<"/[lang]/week">, "searchParams">;

const DAYS = ["a", "b", "c", "d", "e"];

async function getTitle() {
  const t = await getExtracted();
  return t({ description: "[timetable] A teacher's classes of one week.", message: "Week" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

function WeekSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-5 gap-1.5 lg:gap-2">
      {DAYS.map((day) => (
        <Skeleton className="h-80 rounded-xl" key={day} />
      ))}
    </div>
  );
}

async function ShownWeek({ searchParams }: Props) {
  const [t, locale, { day }, account] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    searchParams,
    getAccount(),
  ]);

  const answer = await getWeek({
    day: readDay(day) ?? null,
    // The calendar counts from 1 for Monday to 7, where a language's own Sunday is 0.
    firstWeekday: getFirstWeekday(locale) || DAYS_PER_WEEK,
  });

  if (answer.status === "signedOut") {
    return <SignInGate next="/week" />;
  }

  const week = readyOrMissing(answer);

  const languages = week.schools[0]?.languages ?? [];

  const over = week.days.flatMap(({ events, holiday }) => [
    ...(holiday ? [readName({ language: locale, languages, name: holiday })] : []),
    ...events,
  ]);

  const [first = week.from] = week.days.map(({ date }) => date);

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      action={
        <WeekSteps
          after={getWeekPath(addIsoDays({ day: week.from, days: DAYS_PER_WEEK }))}
          before={getWeekPath(addIsoDays({ day: week.from, days: -DAYS_PER_WEEK }))}
        />
      }
      actions={week.classes.length > 0 && <PrintWeek teacher={account?.name ?? ""} week={week} />}
      title={formatIsoDateRange({
        end: week.days.at(-1)?.date ?? addIsoDays({ day: week.from, days: DAYS_PER_WEEK - 1 }),
        locale,
        start: first,
        today: first,
        year: "never",
      })}
    >
      {week.classes.length === 0 ? (
        <CoverShelf>
          <SchoolCover
            ground="calm"
            line={<FactSegments facts={over} />}
            picture={getKindPicture("nothing")}
            title={t("No classes on these days")}
          />
        </CoverShelf>
      ) : (
        <WeekScreen key={week.from} week={week} />
      )}
    </PlaceChildPage>
  );
}

export default async function WeekPage(props: Props) {
  const [t, title] = await Promise.all([getExtracted(), getTitle()]);

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={title}>
          <WeekSkeleton />
        </PlaceChildPage>
      }
    >
      <ShownWeek {...props} />
    </Suspense>
  );
}
