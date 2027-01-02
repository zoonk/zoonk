"use client";

import { exportAttendanceAction } from "@/lib/export-actions";
import { useChange } from "@/lib/use-change";
import { useSaveTable } from "@/lib/workbook/use-save-table";
import { Button } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const WIDTHS = { name: 30, short: 12 };

/** The attendance on the page as a spreadsheet, a line for each student. Taking it is in the history too. */
export function ExportAttendance({
  classId,
  className,
  subjectId,
  subjects,
  term,
}: {
  classId: string;
  className: string;
  /** Null for every subject. */
  subjectId: string | null;
  subjects: readonly { key: string; name: string }[];
  term: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange({ nothing: t("Nothing to print yet") });
  const save = useSaveTable();
  const nameOf = new Map(subjects.map(({ key, name }) => [key, name]));

  return (
    <Button
      busy={pending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() =>
        change(() => exportAttendanceAction({ classId, classSubjectId: subjectId, term }), {
          onDone: ({ students, times }) =>
            save({
              about: t("A row for each student, and a column for each time attendance was taken."),
              columns: [
                {
                  heading: t({
                    description: "Over a column: a student's number in the class.",
                    message: "Number",
                  }),
                  kind: "number",
                  meaning: t("The student’s number in the class. Empty where a class has none."),
                  value: ({ number }) => number,
                  width: WIDTHS.short,
                },
                {
                  heading: t({ description: "Over a column of names.", message: "Student" }),
                  kind: "text",
                  meaning: t("The student’s name."),
                  value: ({ name }) => name,
                  width: WIDTHS.name,
                },
                ...times.map(({ classSubjectId, day, nth }, index) => ({
                  heading: [day, classSubjectId && nameOf.get(classSubjectId), nth]
                    .filter(Boolean)
                    .join(" "),
                  kind: "text" as const,
                  meaning: t("What was marked that day, by the school’s own codes."),
                  value: ({ cells }: (typeof students)[number]) => cells[index] ?? "",
                  width: WIDTHS.short,
                })),
                {
                  heading: t("Absences"),
                  kind: "number",
                  meaning: t("How many times the student was away."),
                  value: ({ missed }) => missed,
                  width: WIDTHS.short,
                },
              ],
              fileName: `${className} ${term}`,
              rows: students,
              title: className,
            }),
        })
      }
      size="bar"
      type="button"
      variant="outline"
    >
      {/* Beside the other button, its words would push out the way back on a phone. */}
      <span className="max-sm:sr-only">{t("Attendance")}</span>
    </Button>
  );
}
