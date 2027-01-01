"use client";

import { type TypedMark, readTypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useId } from "react";

/** One mark on its own, in a sheet: a number to type or a level to pick. */
export function MarkField({
  disabled,
  isWrong = false,
  label,
  onChange,
  scale,
  text,
}: {
  disabled?: boolean;
  /** What's typed isn't a mark on this scale, and they tried to go on. */
  isWrong?: boolean;
  label: string;
  onChange: (text: string) => void;
  scale: Scale;
  text: string;
}) {
  const id = useId();
  const locale = useAppLocale();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {scale.kind === "levels" ? (
        <NativeSelect
          disabled={disabled}
          id={id}
          onChange={(event) => onChange(event.target.value)}
          value={text}
        >
          <NativeSelectOption value="" />
          {scale.levels.toReversed().map(({ key, label: name }) => (
            <NativeSelectOption key={key} value={key}>
              {name[locale] ?? Object.values(name)[0]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : (
        <Input
          aria-invalid={isWrong || undefined}
          autoComplete="off"
          className="w-28 font-mono"
          disabled={disabled}
          id={id}
          inputMode="decimal"
          onChange={(event) => onChange(event.target.value)}
          value={text}
        />
      )}
    </Field>
  );
}

/** What's in the field, or null while it isn't a mark on this scale. */
export function readField(scale: Scale, text: string): TypedMark | null {
  return readTypedMark({ scale, text });
}
