"use client";

import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { type NumbersAnswer } from "@zoonk/core/schools/ask/query-answer";
import { Button } from "@zoonk/ui/components/button";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { exportAnswerAction } from "./ask-actions";
import { usePartName } from "./use-answer-words";

const PERCENT = 100;

/** The answer as a table. Taking it asks for the second step, and is in the history. */
export function ExportAnswerButton({
  answer: { parts, query, unit },
  schoolId,
}: {
  answer: NumbersAnswer;
  schoolId: string;
}) {
  const t = useExtracted();
  const toName = usePartName();
  const { change, pending } = useChange();

  const toCell = (value: number | null) =>
    value === null ? "" : String(unit === "share" ? Math.round(value * PERCENT) : value);

  // The file's own columns, the same in every language, for whoever reads it with a program.
  const rows = [
    [query.by, unit === "share" ? "percent" : query.number, "before"],
    ...parts.map((part) => [
      toName(part, query.by) || query.by,
      toCell(part.value),
      toCell(part.before),
    ]),
  ];

  return (
    <Button
      busy={pending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() =>
        change(() => exportAnswerAction({ query, schoolId }), {
          onDone: () => downloadFile(toCsv(rows), "answer.csv", "text/csv;charset=utf-8"),
        })
      }
      type="button"
      variant="outline"
    >
      {t("Download")}
    </Button>
  );
}
