"use client";

import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";

export type Grade = { key: string; name: string };

export function GradePick({
  children,
  disabled = false,
  grades,
  id,
  label,
  onPick,
  value,
}: {
  /** More to pick from, after the grades. */
  children?: React.ReactNode;
  disabled?: boolean;
  grades: readonly Grade[];
  /** For a label that shows over it. */
  id?: string;
  label: string;
  onPick: (key: string) => void;
  value: string;
}) {
  const t = useExtracted();

  return (
    <NativeSelect
      aria-label={label}
      disabled={disabled}
      id={id}
      onChange={(event) => onPick(event.target.value)}
      value={value}
    >
      <NativeSelectOption disabled value="">
        {t({ description: "An empty box where a school year is picked.", message: "Grade" })}
      </NativeSelectOption>
      {grades.map(({ key, name }) => (
        <NativeSelectOption key={key} value={key}>
          {name}
        </NativeSelectOption>
      ))}
      {children}
    </NativeSelect>
  );
}
