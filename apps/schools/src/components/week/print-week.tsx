"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type Week } from "@zoonk/core/schools/teaching/get-week";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { WeekPlan } from "@zoonk/print/documents/week-plan";
import { PrintNow } from "@zoonk/print/print-now";
import { Button } from "@zoonk/ui/components/button";
import { formatClockTime, formatIsoDateRange } from "@zoonk/utils/date-format";
import { getPaper } from "@zoonk/utils/paper-size";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { listStarts, useDayNames } from "./week-grid";
import { isShown, toPlaceKey } from "./week-parts";

/** The week on paper, for a coordinator or whoever stands in. */
function WeekPages({ teacher, week }: { teacher: string; week: Week }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { listOver, nameDay, numberDay } = useDayNames(week);
  const { days, schools, tracks } = week;
  const classes = week.classes.filter((one) => isShown(one));
  const [school] = schools;
  const [start = week.from, end = start] = [days.at(0)?.date, days.at(-1)?.date];

  return (
    <WeekPlan
      classes={classes.flatMap((shown) => {
        const track = tracks[shown.track];
        const own = schools.find(({ id }) => id === track?.schoolId);

        return track && own
          ? [
              {
                className: track.className,
                day: shown.time.day,
                id: toPlaceKey(shown),
                isSkipped: shown.planned?.state === "skipped",
                note:
                  shown.title && !shown.planned
                    ? t({
                        description: "What a class would do next, that nobody planned yet.",
                        message: "Suggested",
                      })
                    : null,
                time: shown.time.starts ?? "",
                title: shown.title ? (
                  <ItemLine text={shown.title} />
                ) : (
                  readName({ language: locale, languages: own.languages, name: track.subjectName })
                ),
              },
            ]
          : [];
      })}
      days={days.map((day) => ({
        date: day.date,
        name: `${nameDay(day.date)} ${numberDay(day.date)}`,
        over: listOver(day),
      }))}
      details={[teacher].filter(Boolean)}
      id="week"
      lang={locale}
      paper={getPaper(school?.place ?? "")}
      school={{
        crest: schools.length === 1 ? (school?.crestUrl ?? undefined) : undefined,
        name: schools.map(({ name }) => name).join(", "),
      }}
      times={listStarts(classes).map((time) => ({
        label: time && formatClockTime({ locale, time }),
        time,
      }))}
      title={formatIsoDateRange({ end, locale, start, today: school?.today ?? start })}
      words={{ time: t({ description: "Over the hours of a timetable's rows.", message: "Time" }) }}
    />
  );
}

/** Prints the week that's on the page. */
export function PrintWeek({ teacher, week }: { teacher: string; week: Week }) {
  const t = useExtracted();
  const [isPrinting, setIsPrinting] = useState(false);

  return (
    <>
      <Button busy={isPrinting} onClick={() => setIsPrinting(true)} size="bar" variant="outline">
        <PrinterIcon aria-hidden="true" data-icon="inline-start" />
        {t({ description: "Prints what's on the page.", message: "Print" })}
      </Button>
      {isPrinting && (
        <PrintNow onDone={() => setIsPrinting(false)}>
          <WeekPages teacher={teacher} week={week} />
        </PrintNow>
      )}
    </>
  );
}
