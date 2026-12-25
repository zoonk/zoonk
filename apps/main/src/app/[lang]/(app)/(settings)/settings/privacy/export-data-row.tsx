"use client";

import { DownloadRow } from "@zoonk/learn/_components/download-row";
import { useExtracted } from "next-intl";
import { exportAccountDataAction } from "./export-data-action";

export function ExportDataRow() {
  const t = useExtracted();

  return (
    <DownloadRow
      fileName="zoonk-data.json"
      label={t("A copy of your data")}
      load={exportAccountDataAction}
    />
  );
}
