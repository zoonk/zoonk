"use client";

import { useChange } from "@/lib/use-change";
import { type AskedReportFile } from "@/lib/workbook/asked-report";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { askToTakeReportAction } from "./result-actions";

/** Saves a report as a spreadsheet. Asks who they are first, since a download that already began can't. */
export function useDownloadReport() {
  const { change, pending } = useChange();
  const pathname = usePathname();

  const take = (report: AskedReportFile) =>
    change(() => askToTakeReportAction(report), {
      onDone: () => {
        // The same language as the page they're on.
        const [before = ""] = globalThis.location.pathname.split(pathname);
        const query = new URLSearchParams({ report: JSON.stringify(report) });
        globalThis.location.assign(`${before}/results/download?${query.toString()}`);
      },
    });

  return { pending, take };
}
