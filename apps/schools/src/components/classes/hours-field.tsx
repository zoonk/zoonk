"use client";

import { type ReadHours, writeHours } from "@zoonk/core/schools/classes/class-hours";
import { CHIP_CLASS } from "@zoonk/learn/_components/chip";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type ClassView } from "./class-setup-view";

const MAX_TEXT = 300;

/** Hours in the school's own words, read back at once as the days and times we understood. */
export function HoursField({
  cycle,
  onChange,
  read,
  text,
}: {
  cycle: ClassView["cycle"];
  onChange: (text: string) => void;
  read: ReadHours;
  text: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const id = useId();
  const noteId = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("When it meets")}</FieldLabel>
      <Input
        aria-describedby={noteId}
        autoComplete="off"
        id={id}
        maxLength={MAX_TEXT}
        onChange={(event) => onChange(event.target.value)}
        placeholder={
          cycle.by === "classDay"
            ? t({
                description:
                  "An example of hours for a timetable of A and B days. Keep the letters A and B.",
                message: "A at 9:00, B at 10:15",
              })
            : t("Mon and Wed at 9:00")
        }
        value={text}
      />
      <div className="flex min-h-5.5 flex-wrap items-center gap-1.5" id={noteId} role="status">
        {read.meets.map((time) => (
          <span className={CHIP_CLASS} key={`${time.day} ${time.starts}`}>
            {writeHours({ cycle, language: locale, meets: [time] })}
          </span>
        ))}
        {read.unread.length > 0 && (
          <span className="flex items-center gap-1.5 text-sm">
            <CircleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
            {t("We didn’t get “{words}”", { words: read.unread.join(" ") })}
          </span>
        )}
      </div>
    </Field>
  );
}
