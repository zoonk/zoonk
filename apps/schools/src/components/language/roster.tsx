"use client";
import { toCsv } from "@/lib/to-csv";
import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { downloadFile } from "@zoonk/utils/download";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { classProgress, weekRows, weeklyShare } from "./week";

export function Roster({
  classSubjectId,
  report,
}: {
  classSubjectId: string;
  report: LanguageWeeks;
}) {
  const t = useExtracted();
  const format = useFormatIsoDate();
  const [index, setIndex] = useState(0);
  const { weeks } = report;
  const week = weeks[index];

  if (!week) {
    return null;
  }

  const { done, count } = classProgress(week);

  const date = (day: string) => format(day);

  function download() {
    const rows = weekRows(weeks, t("Student"), ({ from, minutes }) =>
      t("{date} ({minutes} min)", { date: from, minutes: String(minutes) }),
    );

    downloadFile(toCsv(rows), "minutes.csv", "text/csv;charset=utf-8");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          disabled={index === weeks.length - 1}
          aria-label={t("Earlier week")}
          onClick={() => setIndex(index + 1)}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <span className="grow">{t("Week of {date}", { date: date(week.from) })}</span>
        <Button
          variant="ghost"
          disabled={!index}
          aria-label={t("Next week")}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
        {report.canExport && (
          <Button variant="outline" onClick={download} aria-label={t("Download all weeks")}>
            <DownloadIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <h2 aria-live="polite" className="text-xl font-semibold">
        {count
          ? t("{done} of {count} did it", { count: String(count), done: String(done) })
          : t("No weekly goal")}
      </h2>
      <div className="divide-y">
        {week.students.map((student) => (
          <LearnLink
            key={student.enrollmentId}
            href={`/classes/language/${classSubjectId}/${student.personId}?week=${week.from}`}
            className="hover:bg-muted flex items-center gap-4 py-3"
          >
            <PersonFace
              person={{ id: student.personId, name: student.name.full }}
              share={weeklyShare(student)}
            />
            <span className="grow font-medium">{student.name.full}</span>
            <span className="text-muted-foreground tabular-nums">
              {t("{minutes} min", { minutes: String(student.minutes) })}
            </span>
            <ChevronRightIcon aria-hidden="true" className="size-4" />
          </LearnLink>
        ))}
      </div>
    </div>
  );
}
