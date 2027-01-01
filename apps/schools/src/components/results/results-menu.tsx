"use client";

import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { type Measure } from "@zoonk/core/schools/results/see-results";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon, GraduationCapIcon, ListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { exportResultsAction, exportTownAction } from "./result-actions";

/** The file's own columns, the same in every language, for whoever reads it with a program. */
const COLUMNS = {
  school: ["grade", "class", "subject", "percent", "percent_last_term", "students"],
  town: ["grade", "school", "subject", "percent", "change", "students"],
};

type Table =
  | { kind: "school"; measure: Measure; termKey: string }
  | {
      kind: "town";
      source: string;
      /** One of them, or all when it's left out. */
      square?: { gradeKey: string; subjectKey: string };
    };

/** What's rarer than looking at the results: the same as a table, which is in the history too, and what teachers learned. */
export function ResultsMenu({
  hasTraining = false,
  questionsHref,
  schoolId,
  table,
}: {
  hasTraining?: boolean;
  /** What a test asked there. */
  questionsHref?: string;
  schoolId: string;
  /** Left out for whoever may not take the numbers out, or with none. */
  table: Table | null;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const { change, pending } = useChange();

  if (!table && !hasTraining && !questionsHref) {
    return null;
  }

  const take = (from: Table) =>
    change(
      () =>
        from.kind === "school"
          ? exportResultsAction({
              language,
              measure: from.measure,
              schoolId,
              termKey: from.termKey,
            })
          : exportTownAction({
              language,
              schoolId,
              source: from.source,
              square: from.square ?? null,
            }),
      {
        onDone: ({ rows }) =>
          downloadFile(
            toCsv([[...COLUMNS[from.kind]], ...rows]),
            "results.csv",
            "text/csv;charset=utf-8",
          ),
      },
    );

  return (
    <TaskHeaderMenu>
      {questionsHref && (
        <DropdownMenuItem render={<LearnLink href={questionsHref} />}>
          <ListIcon aria-hidden="true" />
          {t({ description: "[question-label] The questions of a test.", message: "Questions" })}
        </DropdownMenuItem>
      )}
      {table && (
        <DropdownMenuItem disabled={pending} onClick={() => take(table)}>
          <DownloadIcon aria-hidden="true" />
          {t("Download")}
        </DropdownMenuItem>
      )}
      {hasTraining && (
        <DropdownMenuItem render={<LearnLink href="/results/training" />}>
          <GraduationCapIcon aria-hidden="true" />
          {t({
            description: "Opens the courses a school's teachers took, and for how long.",
            message: "Teacher training",
          })}
        </DropdownMenuItem>
      )}
    </TaskHeaderMenu>
  );
}
