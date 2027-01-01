"use client";

import { exportStudentsAction } from "@/lib/export-actions";
import { useChange } from "@/lib/use-change";
import { useSaveTable } from "@/lib/workbook/use-save-table";
import { type Column } from "@/lib/workbook/write-workbook";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const WIDTHS = { long: 44, name: 24, short: 14 };

/** In the order `exportStudents` lists them. */
function useListColumns(): Column[] {
  const t = useExtracted();

  return [
    {
      heading: t({
        description: "Over a column: a student's number in the class.",
        message: "Number",
      }),
      kind: "number",
      meaning: t("The student’s number in the class. Empty where a class has none."),
      width: WIDTHS.short,
    },
    {
      heading: t("Family name"),
      kind: "text",
      meaning: t("The student’s family name."),
      width: WIDTHS.name,
    },
    {
      heading: t("First name"),
      kind: "text",
      meaning: t("The student’s first name, as on their papers."),
      width: WIDTHS.name,
    },
    {
      heading: t("Goes by"),
      kind: "text",
      meaning: t("What everybody calls the student, when it’s another name."),
      width: WIDTHS.name,
    },
    {
      heading: t("Date of birth"),
      kind: "day",
      meaning: t("The day the student was born."),
      width: WIDTHS.short,
    },
    {
      heading: t({ description: "Over a column of school years.", message: "Grade" }),
      kind: "text",
      meaning: t("The students’ school year."),
      width: WIDTHS.short,
    },
    {
      heading: t("Official numbers"),
      kind: "text",
      meaning: t("The numbers the student has with the government or the school."),
      width: WIDTHS.name,
    },
    {
      heading: t("Home address"),
      kind: "text",
      meaning: t("Where the student lives. Empty for whoever may not see families."),
      width: WIDTHS.long,
    },
    {
      heading: t({ description: "The adults of a student.", message: "Family" }),
      kind: "text",
      meaning: t("The adults the school may talk to, with their phones and emails."),
      width: WIDTHS.long,
    },
  ];
}

/** The class's list as a spreadsheet. Taking it is in the history too. */
export function DownloadListItem({ id, name }: Pick<SeenClass, "id" | "name">) {
  const t = useExtracted();
  const columns = useListColumns();
  const save = useSaveTable();
  const { change, pending } = useChange();

  return (
    <DropdownMenuItem
      disabled={pending}
      onClick={() =>
        change(() => exportStudentsAction({ classId: id }), {
          onDone: ({ rows }) =>
            save({
              about: t("A row for each student in the class today."),
              columns: columns.map((column, index) => ({
                ...column,
                value: (row: string[]) => toNumberIf(column, row[index] ?? ""),
              })),
              fileName: name,
              rows,
              title: name,
            }),
        })
      }
    >
      <DownloadIcon aria-hidden="true" />
      {t({
        description: "[button] Saves a class's students as a spreadsheet.",
        message: "Download the list",
      })}
    </DropdownMenuItem>
  );
}

const toNumberIf = ({ kind }: Column, text: string) =>
  kind === "number" && text ? Number(text) : text;
