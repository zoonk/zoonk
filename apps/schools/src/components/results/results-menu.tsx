"use client";

import { type AskedReportFile } from "@/lib/workbook/asked-report";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { DownloadIcon, GraduationCapIcon, ListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDownloadReport } from "./use-download-report";

/** What's rarer than looking at the results: the same as a spreadsheet, and what teachers learned. */
export function ResultsMenu({
  hasTraining = false,
  questionsHref,
  report,
}: {
  hasTraining?: boolean;
  /** What a test asked there. */
  questionsHref?: string;
  /** Null for whoever may not take the numbers out, or with none. */
  report: AskedReportFile | null;
}) {
  const t = useExtracted();
  const { pending, take } = useDownloadReport();

  if (!report && !hasTraining && !questionsHref) {
    return null;
  }

  return (
    <TaskHeaderMenu>
      {questionsHref && (
        <DropdownMenuItem render={<LearnLink href={questionsHref} />}>
          <ListIcon aria-hidden="true" />
          {t({ description: "[question-label] The questions of a test.", message: "Questions" })}
        </DropdownMenuItem>
      )}
      {report && (
        <DropdownMenuItem disabled={pending} onClick={() => take(report)}>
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
