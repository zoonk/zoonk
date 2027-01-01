"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useFormatIsoDate, useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { saveFile } from "@zoonk/utils/download";
import { useExtracted } from "next-intl";
import { makeTab } from "./make-tab";
import { WORKBOOK_TYPE, writeWorkbook } from "./write-workbook";

/** Saves what a page already has as a spreadsheet: one tab of it, after the one that explains it. */
export function useSaveTable() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const onFailed = useChangeSaveFailed();
  const today = useIsoToday();

  return function save<Row>({
    fileName,
    title,
    ...tab
  }: Omit<Parameters<typeof makeTab<Row>>[0], "name"> & { fileName: string; title: string }) {
    const book = writeWorkbook({
      facts: [
        t({
          description: "In a downloaded spreadsheet. {day} is a date.",
          message: "Made on {day}",
          values: { day: formatDate(today, "row", { year: "always" }) },
        }),
      ],
      readMe: t({
        description: "The name of the first tab of a spreadsheet, which explains the others.",
        message: "Read me",
      }),
      tabs: [makeTab({ ...tab, name: title })],
      title,
    });

    new Response(book)
      .blob()
      .then((file) => saveFile(new Blob([file], { type: WORKBOOK_TYPE }), `${fileName}.xlsx`))
      .catch(() => onFailed());
  };
}
