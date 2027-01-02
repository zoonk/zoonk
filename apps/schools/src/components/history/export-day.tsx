"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { exportHistoryAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { useSaveTable } from "@/lib/workbook/use-save-table";
import { type Column } from "@/lib/workbook/write-workbook";
import { Button } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

const WIDTHS = { long: 60, name: 24, short: 16 };

/** In the order `exportHistory` lists them. */
function useHistoryColumns(): Column[] {
  const t = useExtracted();

  return [
    {
      heading: t("When"),
      kind: "text",
      meaning: t("The day and the time, in UTC."),
      width: WIDTHS.name,
    },
    {
      heading: t({
        description: "[by-whom] Over a column: the person who did something.",
        id: "byWhom",
        message: "Who",
      }),
      kind: "text",
      meaning: t("Who did it."),
      width: WIDTHS.name,
    },
    {
      heading: t({ description: "Over a column: a person's job at a school.", message: "Role" }),
      kind: "text",
      meaning: t("What they do at the school."),
      width: WIDTHS.short,
    },
    {
      heading: t({
        description: "Over a column of “see” and “change”.",
        message: "Seen or changed",
      }),
      kind: "text",
      meaning: t("“see” when they opened it, and “change” when they changed it."),
      width: WIDTHS.short,
    },
    {
      heading: t({ description: "Over a column: a part of a school's records.", message: "Part" }),
      kind: "text",
      meaning: t("Which part of the records it’s in."),
      width: WIDTHS.short,
    },
    {
      heading: t({ description: "Over a column: what somebody did.", message: "What" }),
      kind: "text",
      meaning: t("What they did, by its name in our system."),
      width: WIDTHS.name,
    },
    {
      heading: t({ description: "Over a column: whom a change is about.", message: "About" }),
      kind: "text",
      meaning: t("Whom it’s about, when it’s about somebody."),
      width: WIDTHS.name,
    },
    {
      heading: t({ description: "The class a student is in.", message: "Class" }),
      kind: "text",
      meaning: t("The class, as the school calls it."),
      width: WIDTHS.short,
    },
    {
      heading: t({ description: "Over a column of older values.", message: "Before" }),
      kind: "text",
      meaning: t("What was there. Empty when there was nothing."),
      width: WIDTHS.long,
    },
    {
      heading: t({ description: "Over a column of newer values.", message: "After" }),
      kind: "text",
      meaning: t("What’s there since."),
      width: WIDTHS.long,
    },
  ];
}

/** One day's history as a file. Taking it is in the history too. */
export function ExportDay({ schoolId, today }: { schoolId: string; today: string }) {
  const t = useExtracted();
  const columns = useHistoryColumns();
  const save = useSaveTable();
  const title = t({ description: "Who saw or changed what in a school.", message: "Who did what" });
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const [day, setDay] = useState(today);

  const take = () =>
    change(() => exportHistoryAction({ day, schoolId }), {
      onDone: ({ rows }) => {
        setIsOpen(false);

        save({
          about: t("A row for each thing somebody opened or changed that day."),
          columns: columns.map((column, index) => ({
            ...column,
            value: (row: string[]) => row[index] ?? "",
          })),
          fileName: `${title} ${day}`,
          rows,
          title,
        });
      },
    });

  return (
    <>
      <Button
        icon={<DownloadIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        size="bar"
        type="button"
        variant="outline"
      >
        {t("Download a day")}
      </Button>
      <FormSheet
        action={t("Download")}
        busy={pending}
        canSave={day !== ""}
        onClose={() => setIsOpen(false)}
        onSubmit={take}
        open={isOpen}
        title={t("Download a day")}
      >
        <TextField
          label={t("Which day?")}
          max={today}
          onChange={setDay}
          required
          type="date"
          value={day}
        />
      </FormSheet>
    </>
  );
}
