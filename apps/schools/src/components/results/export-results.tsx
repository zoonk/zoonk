"use client";

import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { type Measure } from "@zoonk/core/schools/results/see-results";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { exportResultsAction } from "./result-actions";

/** The file's own columns, the same in every language, for whoever reads it with a program. */
const COLUMNS = ["grade", "class", "subject", "percent", "percent_last_term", "students"];

/** The picture as a table. Taking it is in the history too. */
export function ExportResults({
  measure,
  schoolId,
  termKey,
}: {
  measure: Measure;
  schoolId: string;
  termKey: string;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() =>
        change(() => exportResultsAction({ language, measure, schoolId, termKey }), {
          onDone: ({ rows }) =>
            downloadFile(toCsv([COLUMNS, ...rows]), "results.csv", "text/csv;charset=utf-8"),
        })
      }
      size="bar"
      type="button"
      variant="outline"
    >
      {t("Download")}
    </Button>
  );
}
