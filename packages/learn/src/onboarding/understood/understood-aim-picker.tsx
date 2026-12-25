"use client";

import { toLanguageAimBand } from "@zoonk/core/language/aims/language-aims";
import { AimPicker } from "../../language-aim/aim-picker";
import { type UnderstoodRow as Row } from "./use-understood-rows";

export function AimRowPicker({
  onSave,
  row,
}: {
  onSave: (value: string) => Promise<boolean>;
  row: Row;
}) {
  return (
    <AimPicker
      label={row.label}
      onPick={onSave}
      options={(row.aimChoices ?? []).map((choice) => ({
        aim: choice.aim,
        name: choice.aim === toLanguageAimBand(row.value) ? row.value : undefined,
      }))}
      value={row.value}
    />
  );
}
