"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { FaceGrid, FaceTile } from "@/components/look/face-grid";
import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { AmountTiles } from "./amount-tiles";
import { type WeekStudent } from "./week";

const MOST_MINUTES = 300;

/** Who it's for: everybody until somebody is taken out. */
function Whom({
  onChange,
  picked,
  students,
}: {
  onChange: (picked: string[]) => void;
  picked: readonly string[];
  students: readonly WeekStudent[];
}) {
  const t = useExtracted();
  const isEveryone = picked.length === students.length;

  const label = isEveryone
    ? t("Everyone")
    : t("{count, plural, one {# student} other {# students}}", { count: picked.length });

  return (
    <QuietDisclosure label={label}>
      <div className="pt-3">
        <FaceGrid label={t("Whom it’s for")}>
          {students.map(({ enrollmentId, name, personId }) => {
            const isPicked = picked.includes(enrollmentId);

            return (
              <FaceTile
                checked={isPicked}
                id={enrollmentId}
                key={enrollmentId}
                mark={isPicked && <CheckIcon aria-hidden="true" />}
                name={name}
                onPress={() =>
                  onChange(
                    isPicked
                      ? picked.filter((id) => id !== enrollmentId)
                      : [...picked, enrollmentId],
                  )
                }
                personId={personId}
                tone={isPicked ? "solid" : "plain"}
              />
            );
          })}
        </FaceGrid>
      </div>
    </QuietDisclosure>
  );
}

/** Who has another amount, since one for everyone would take it from them. */
function OwnAmounts({
  own,
  students,
}: {
  own: LanguageWeeks["own"];
  students: readonly WeekStudent[];
}) {
  const t = useExtracted();
  const list = new Intl.ListFormat(useAppLocale());

  const lines = own.flatMap(({ enrollmentIds, minutes }) => {
    const names = students
      .filter(({ enrollmentId }) => enrollmentIds.includes(enrollmentId))
      .map(({ name }) => name.short);

    return names.length > 0 ? [{ minutes, names: list.format(names) }] : [];
  });

  return (
    lines.length > 0 && (
      <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
        {lines.map(({ minutes, names }) => (
          <li key={names}>
            {t({
              description:
                "In a sheet that sets how many minutes a class practices each week: the students who have another amount, such as “Ana and Ben: 10 minutes a week”.",
              message: "{names}: {count, plural, one {# minute} other {# minutes}} a week",
              values: { count: minutes, names },
            })}
          </li>
        ))}
      </ul>
    )
  );
}

/** Another amount, only some students, or no goal at all. */
export function MinutesSheet({
  busy,
  onClose,
  onSave,
  report: { own, rule, starts },
  startsWith,
  week: { from, students },
}: {
  busy: boolean;
  onClose: () => void;
  onSave: (asked: { enrollmentIds: string[]; minutes: number }) => void;
  report: LanguageWeeks;
  startsWith: number;
  week: LanguageWeeks["weeks"][number];
}) {
  const t = useExtracted();
  const format = useFormatIsoDate();
  const fieldId = useId();
  const [minutes, setMinutes] = useState(startsWith);

  const [picked, setPicked] = useState(() =>
    rule && rule.enrollmentIds.length > 0
      ? rule.enrollmentIds
      : students.map(({ enrollmentId }) => enrollmentId),
  );

  // Nobody left out means the class, so whoever joins it later has it too.
  const enrollmentIds = picked.length === students.length ? [] : picked;

  return (
    <FormSheet
      beside={
        rule &&
        rule.minutes > 0 && (
          <Button
            disabled={busy}
            onClick={() => onSave({ enrollmentIds: [], minutes: 0 })}
            size="lg"
            variant="ghost"
          >
            {t({
              description: "On a button. A class stops having minutes to practice each week.",
              message: "Stop",
            })}
          </Button>
        )
      }
      busy={busy}
      canSave={minutes >= 1 && minutes <= MOST_MINUTES && picked.length > 0}
      onClose={onClose}
      onSubmit={() => onSave({ enrollmentIds, minutes })}
      title={t("Minutes a week")}
    >
      <AmountTiles minutes={minutes} onPick={setMinutes} />
      <Field>
        <FieldLabel htmlFor={fieldId}>{t("Another amount")}</FieldLabel>
        <Input
          className="w-28"
          id={fieldId}
          inputMode="numeric"
          max={MOST_MINUTES}
          min={1}
          onChange={(event) => setMinutes(Number(event.target.value))}
          type="number"
          value={minutes || ""}
        />
      </Field>
      <Whom onChange={setPicked} picked={picked} students={students} />
      {rule?.enrollmentIds.length === 0 && <OwnAmounts own={own} students={students} />}
      {starts > from && (
        <p className="text-muted-foreground text-sm">
          {t("Starts {date}", { date: format(starts) })}
        </p>
      )}
    </FormSheet>
  );
}
