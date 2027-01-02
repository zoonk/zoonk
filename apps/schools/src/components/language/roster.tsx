"use client";
import { StudentWall } from "@/components/look/student-wall";
import { WeekSteps } from "@/components/week/week-steps";
import { getClassPath } from "@/lib/school-paths";
import { useSaveTable } from "@/lib/workbook/use-save-table";
import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type WeekStudent, classProgress, weekRows, weeklyShare } from "./week";

const WIDTHS = { name: 30, week: 18 };

function group({ minutes, target }: WeekStudent) {
  if (!target) {
    return 2;
  }

  return minutes < target ? 0 : 1;
}

export function Roster({
  className,
  classSubjectId,
  report,
  index,
}: {
  className: string;
  classSubjectId: string;
  report: LanguageWeeks;
  index: number;
}) {
  const t = useExtracted();
  const format = useFormatIsoDate();
  const save = useSaveTable();
  const { weeks } = report;
  const week = weeks[index];

  if (!week) {
    return null;
  }

  const { done, count } = classProgress(week);
  const path = `/classes/language/${classSubjectId}`;
  const earlier = weeks[index + 1];
  const later = weeks[index - 1];
  const date = format(week.from);

  function download() {
    const [headings = [], ...rows] = weekRows(weeks, t("Student"), ({ from, minutes }) =>
      t("{date} ({minutes} min)", { date: from, minutes: String(minutes) }),
    );

    save({
      about: t("A row for each student, and a column for each week."),
      columns: headings.map((heading, at) => ({
        heading,
        kind: at === 0 ? "text" : "number",
        meaning:
          at === 0
            ? t("The student’s name.")
            : t(
                "The minutes the student practiced in the week that began that day, and the class’s goal.",
              ),
        value: (row: string[]) => (at === 0 ? row[0] : row[at] && Number(row[at])) || null,
        width: at === 0 ? WIDTHS.name : WIDTHS.week,
      })),
      fileName: `${className} ${week?.from ?? ""}`,
      rows,
      title: className,
    });
  }

  const readout = count
    ? t("{done} of {count} did it", { count: String(count), done: String(done) })
    : t("No weekly goal");

  const title = index === 0 ? t("Minutes this week") : t("Week of {date}", { date });

  return (
    <PlaceChildPage
      action={
        weeks.length > 1 && (
          <WeekSteps
            after={later && `${path}?week=${later.from}`}
            before={earlier && `${path}?week=${earlier.from}`}
          />
        )
      }
      back={{ href: getClassPath(report.classId), label: className }}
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
      subtitle={readout}
      title={title}
    >
      <StudentWall
        label={t("Students")}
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
