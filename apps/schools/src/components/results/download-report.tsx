"use client";

import { type AskedReportFile } from "@/lib/workbook/asked-report";
import { Button } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDownloadReport } from "./use-download-report";

/** A class's report as a spreadsheet, at the end of its page's bar. */
export function DownloadReport({
  asked,
}: {
  asked: Omit<Extract<AskedReportFile, { of: "class" }>, "of">;
}) {
  const t = useExtracted();
  const { pending, take } = useDownloadReport();

  return (
    <Button
      aria-label={t("Download")}
      busy={pending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() => take({ ...asked, of: "class" })}
      size="icon-bar"
      type="button"
      variant="ghost"
    />
  );
}
