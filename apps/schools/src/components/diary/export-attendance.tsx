"use client";

import { exportAttendanceAction } from "@/lib/export-actions";
import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { Button } from "@zoonk/ui/components/button";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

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
  const nameOf = new Map(subjects.map(({ key, name }) => [key, name]));

  return (
    <Button
      busy={pending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() =>
        change(() => exportAttendanceAction({ classId, classSubjectId: subjectId, term }), {
          onDone: ({ students, times }) => {
            const days = times.map(({ classSubjectId, day, nth }) =>
              [day, classSubjectId && nameOf.get(classSubjectId), nth].filter(Boolean).join(" "),
            );

            const rows = students.map(({ cells, missed, name, number }) => [
              String(number ?? ""),
              name,
              ...cells,
              String(missed),
            ]);

            downloadFile(
              toCsv([["number", "name", ...days, "missed"], ...rows]),
              `${className} ${term}.csv`,
              "text/csv;charset=utf-8",
            );
          },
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
