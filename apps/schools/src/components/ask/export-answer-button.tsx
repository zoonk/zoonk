"use client";

import { useChange } from "@/lib/use-change";
import { useSaveTable } from "@/lib/workbook/use-save-table";
import { type NumbersAnswer } from "@zoonk/core/schools/ask/query-answer";
import { Button } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { exportAnswerAction } from "./ask-actions";
import { usePartName } from "./use-answer-words";

const NAME_WIDTH = 30;
const NUMBER_WIDTH = 14;

/** The answer as a spreadsheet. Taking it asks for the second step, and is in the history. */
export function ExportAnswerButton({
  answer: { parts, query, unit },
  schoolId,
}: {
  answer: NumbersAnswer;
  schoolId: string;
}) {
  const t = useExtracted();
  const save = useSaveTable();
  const toName = usePartName();

  const title = t({
    description: "[noun] The name of a spreadsheet with an answer about a school.",
    id: "schoolAnswer",
    message: "Answer",
  });

  const { change, pending } = useChange();

  const isShare = unit === "share";

  const number = {
    kind: isShare ? ("percent" as const) : ("number" as const),
    width: NUMBER_WIDTH,
  };

  const download = () =>
    save({
      about: t("The numbers on the page, a row for each."),
      columns: [
        {
          heading: t({
            description: "[item-name] What a school, a class, a subject or a role is called.",
            id: "itemName",
            message: "Name",
          }),
          kind: "text",
          meaning: t("What the number is about."),
          value: (part) => toName(part, query.by) || query.by,
          width: NAME_WIDTH,
        },
        {
          ...number,
          heading: t({ description: "Over a column of numbers.", message: "Number" }),
          meaning: isShare ? t("What part of them, out of a hundred.") : t("How many there are."),
          value: ({ value }) => value,
        },
        {
          ...number,
          heading: t({
            description: "Over a column of the same numbers in the stretch of time before.",
            message: "Earlier",
          }),
          meaning: t(
            "The same in the stretch of time before. Empty when there’s nothing to compare.",
          ),
          value: ({ before }) => before,
        },
      ],
      fileName: title,
      rows: parts,
      title,
    });

  return (
    <Button
      busy={pending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={() => change(() => exportAnswerAction({ query, schoolId }), { onDone: download })}
      type="button"
      variant="outline"
    >
      {t("Download")}
    </Button>
  );
}
