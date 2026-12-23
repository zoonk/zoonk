"use client";

import { LanguageFocusPicker } from "../../language-aim/language-focus";
import { InstrumentRowPicker } from "./instrument-picker";
import { PurposePicker } from "./purpose-picker";
import { AimRowPicker } from "./understood-aim-picker";
import { CountryRowPicker } from "./understood-country-picker";
import { type UnderstoodRow as Row } from "./use-understood-rows";

export function RowOwnPicker({
  onSave,
  row,
}: {
  onSave: (value: string) => Promise<boolean>;
  row: Row;
}) {
  const kind = row.editable?.kind;

  if (kind === "purpose") {
    return <PurposePicker value={row.purpose ?? null} onSave={onSave} label={row.label} />;
  }

  if (kind === "aim") {
    return <AimRowPicker onSave={onSave} row={row} />;
  }

  if (kind === "contentCountry") {
    return <CountryRowPicker onSave={onSave} row={row} />;
  }

  if (row.instrument) {
    return <InstrumentRowPicker instrument={row.instrument} label={row.label} onSave={onSave} />;
  }

  return kind === "focus" && row.focus ? (
    <LanguageFocusPicker
      callsRequirePlus={row.focus.callsRequirePlus}
      label={row.label}
      onPick={onSave}
      value={row.focus.value}
    />
  ) : null;
}
