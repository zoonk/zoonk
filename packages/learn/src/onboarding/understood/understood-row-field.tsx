"use client";

import { getTargetDateBounds } from "@zoonk/core/plans/target-date-bounds";
import { Input } from "@zoonk/ui/components/input";
import { useId } from "react";
import { useTodayInZone } from "../../_utils/iso-date";
import { CountryField } from "../../language-variety/country-field";
import { ScriptChoices } from "../../language-variety/script-choices";
import { type UnderstoodRow as Row } from "./use-understood-rows";

/** The deadlines a fix can save, counted from when the editor or button appeared. */
export function useDateBounds(timeZone: string) {
  return getTargetDateBounds(useTodayInZone(timeZone));
}

/** What a row's editor edits with: a script's choices, a country field or a text or date input. */
export function RowEditorField({
  country,
  label,
  maxLength,
  onCancel,
  onChange,
  script,
  timeZone,
  type,
  value,
}: {
  country: Row["country"];
  label: string;
  maxLength: number;
  onCancel: () => void;
  onChange: (value: string) => void;
  script: Row["script"];
  timeZone: string;
  type: NonNullable<Row["editable"]>["kind"];
  value: string;
}) {
  const bounds = useDateBounds(timeZone);
  const inputId = useId();

  return (
    <>
      {!script && (
        <label className="sr-only" htmlFor={inputId}>
          {label}
        </label>
      )}
      {script && (
        <ScriptChoices
          choices={script.choices}
          language={script.language}
          onChange={onChange}
          value={script.choices.find((choice) => choice.code === value)?.code ?? null}
        />
      )}
      {!script && country && (
        <CountryField
          autoFocus
          choices={country.choices}
          id={inputId}
          language={country.language}
          onChange={(region) => onChange(region ?? "")}
          onKeyDown={(event) => event.key === "Escape" && onCancel()}
          value={value || null}
        />
      )}
      {!script && !country && (
        <Input
          autoFocus
          id={inputId}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && onCancel()}
          type={type}
          value={value}
          {...(type === "date" ? bounds : {})}
        />
      )}
    </>
  );
}
