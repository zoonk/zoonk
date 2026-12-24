"use client";

import { FormSheet } from "@/components/people/form-sheet";
import { exportHistoryAction } from "@/lib/access-actions";
import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { downloadFile } from "@zoonk/utils/download";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

/** The file's own columns, the same in every language, for whoever reads it with a program. */
const COLUMNS = [
  "time",
  "who",
  "role",
  "action",
  "area",
  "what",
  "person",
  "class",
  "before",
  "after",
];

/** One day's history as a file. Taking it is in the history too. */
export function ExportDay({ schoolId, today }: { schoolId: string; today: string }) {
  const t = useExtracted();
  const id = useId();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const [day, setDay] = useState(today);

  const take = () =>
    change(() => exportHistoryAction({ day, schoolId }), {
      onDone: ({ rows }) => {
        downloadFile(toCsv([COLUMNS, ...rows]), `history-${day}.csv`, "text/csv;charset=utf-8");
        setIsOpen(false);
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
        onSave={take}
        open={isOpen}
        title={t("Download a day")}
      >
        <Field>
          <FieldLabel htmlFor={id}>{t("Which day?")}</FieldLabel>
          <Input
            id={id}
            max={today}
            onChange={(event) => setDay(event.target.value)}
            required
            type="date"
            value={day}
          />
        </Field>
      </FormSheet>
    </>
  );
}
