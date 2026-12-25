"use client";

import { exportStudentsAction } from "@/lib/export-actions";
import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { Button } from "@zoonk/ui/components/button";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The file's own columns, the same in every language, for whoever reads it with a program. */
const COLUMNS = [
  "number",
  "family_name",
  "given_name",
  "called_name",
  "birth_date",
  "grade",
  "official_numbers",
  "home_address",
  "family",
];

/** The class's list as a spreadsheet. Taking it is in the history too. */
export function ExportStudents({ classId, className }: { classId: string; className: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      className="self-start"
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() =>
        change(() => exportStudentsAction({ classId }), {
          onDone: ({ rows }) =>
            downloadFile(toCsv([COLUMNS, ...rows]), `${className}.csv`, "text/csv;charset=utf-8"),
        })
      }
      type="button"
      variant="outline"
    >
      {t({
        description: "[button] Saves a class's students as a spreadsheet.",
        message: "Download the list",
      })}
    </Button>
  );
}
