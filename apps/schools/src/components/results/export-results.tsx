"use client";

import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { type Measure } from "@zoonk/core/schools/results/see-results";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { exportResultsAction, exportTownAction } from "./result-actions";

/** The file's own columns, the same in every language, for whoever reads it with a program. */
const COLUMNS = {
  school: ["grade", "class", "subject", "percent", "percent_last_term", "students"],
  town: ["grade", "school", "subject", "percent", "change", "students"],
};

function DownloadTable({
  columns,
  take,
}: {
  columns: readonly string[];
  take: () => ReturnType<typeof exportResultsAction>;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() =>
        change(take, {
          onDone: ({ rows }) =>
            downloadFile(toCsv([[...columns], ...rows]), "results.csv", "text/csv;charset=utf-8"),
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
  const language = useAppLocale();

  return (
    <DownloadTable
      columns={COLUMNS.school}
      take={() => exportResultsAction({ language, measure, schoolId, termKey })}
    />
  );
}

/** Every school of a town, in one square or in all of them. */
export function ExportTown({
  schoolId,
  source,
  square = null,
}: {
  schoolId: string;
  source: string;
  square?: { gradeKey: string; subjectKey: string } | null;
}) {
  const language = useAppLocale();

  return (
    <DownloadTable
      columns={COLUMNS.town}
      take={() => exportTownAction({ language, schoolId, source, square })}
    />
  );
}
