"use client";
import { Pager } from "@/components/look/pager";
import { StudentWall } from "@/components/look/student-wall";
import { ThingHead } from "@/components/look/thing-head";
import { getClassPath } from "@/lib/school-paths";
import { toCsv } from "@/lib/to-csv";
import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type WeekStudent, classProgress, weekRows, weeklyShare } from "./week";

function group({ minutes, target }: WeekStudent) {
  if (!target) {
    return 2;
  }

  return minutes < target ? 0 : 1;
}

export function Roster({
  classSubjectId,
  report,
  index,
}: {
  classSubjectId: string;
  report: LanguageWeeks;
  index: number;
}) {
  const t = useExtracted();
  const format = useFormatIsoDate();
  const { weeks } = report;
  const week = weeks[index];

  if (!week) {
    return null;
  }

  const { done, count } = classProgress(week);
  const path = `/classes/language/${classSubjectId}`;
  const earlier = weeks[index + 1];
  const date = format(week.from);

  function download() {
    const rows = weekRows(weeks, t("Student"), ({ from, minutes }) =>
      t("{date} ({minutes} min)", { date: from, minutes: String(minutes) }),
    );

    downloadFile(toCsv(rows), "minutes.csv", "text/csv;charset=utf-8");
  }

  const readout = count
    ? t("{done} of {count} did it", { count: String(count), done: String(done) })
    : t("No weekly goal");

  const title = index === 0 ? t("Minutes this week") : t("Week of {date}", { date });

  const back = index
    ? { href: path, label: t("This week") }
    : { href: getClassPath(report.classId), label: t("Class") };

  return (
    <PlaceChildPage
      back={back}
      actions={
        report.canExport && (
          <TaskHeaderMenu>
            <DropdownMenuItem onClick={download}>
              <DownloadIcon aria-hidden="true" />
              {t("Download all weeks")}
            </DropdownMenuItem>
          </TaskHeaderMenu>
        )
      }
      header={
        <ThingHead
          title={title}
          readout={readout}
          line={
            <Pager
              current={index + 1}
              of={weeks.length}
              open={{ href: earlier ? `${path}?week=${earlier.from}` : path }}
            />
          }
        />
      }
    >
      <StudentWall
        students={week.students
          .toSorted((a, b) => group(a) - group(b))
          .map((student) => ({
            detail: t("{minutes} min", { minutes: String(student.minutes) }),
            href: `${path}/${student.personId}?week=${week.from}`,
            name: student.name,
            personId: student.personId,
            share: weeklyShare(student),
          }))}
      />
    </PlaceChildPage>
  );
}
