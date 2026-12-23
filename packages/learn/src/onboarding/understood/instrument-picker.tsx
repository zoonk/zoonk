"use client";

import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { type InstrumentId } from "@zoonk/core/library/instruments/play-contract";
import { type UnderstoodGoalView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { Button } from "@zoonk/ui/components/button";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChoicePicker } from "../../_components/choice-picker";
import { type Choice, SettingChoiceList } from "../choice-list";
import { InstrumentMark } from "../instrument-mark";
import { type UnderstoodRow } from "./use-understood-rows";

function toInstrumentChoices(instruments: readonly InstrumentChoice[]): Choice<InstrumentId>[] {
  return instruments.map((instrument) => ({
    label: (
      <span className="flex items-center gap-3">
        <InstrumentMark className="text-muted-foreground size-5 shrink-0" instrument={instrument} />
        {instrument.name}
      </span>
    ),
    value: instrument.id,
  }));
}

/** The goal is its instrument, so this row stands in for the goal's name. */
export function useInstrumentRow() {
  const t = useExtracted();

  return function instrumentRow({
    draft,
    instrumentChoices,
  }: Pick<UnderstoodGoalView, "draft" | "instrumentChoices">): UnderstoodRow | null {
    const picked = instrumentChoices.find((choice) => choice.id === draft.instrument);

    return picked
      ? {
          editable: { key: "instrument", kind: "instrument" },
          id: "instrument",
          instrument: { choices: instrumentChoices, picked },
          label: t("Instrument"),
          value: picked.name,
        }
      : null;
  };
}

export function InstrumentRowPicker({
  instrument: { choices, picked },
  label,
  onSave,
}: {
  instrument: NonNullable<UnderstoodRow["instrument"]>;
  label: string;
  onSave: (value: string) => Promise<boolean>;
}) {
  const t = useExtracted();

  return (
    <ChoicePicker<InstrumentId>
      current={picked.id}
      onPick={onSave}
      renderChoices={({ pending, pick }) => (
        <SettingChoiceList
          choices={toInstrumentChoices(choices)}
          label={label}
          onPick={pick}
          pending={pending}
          value={picked.id}
        />
      )}
      title={label}
      trigger={
        <Button
          aria-label={t("Edit {field}", { field: label })}
          className="text-muted-foreground -my-2 shrink-0"
          edge="end"
          size="icon"
          variant="ghost"
        />
      }
    >
      <ChevronDownIcon aria-hidden="true" />
    </ChoicePicker>
  );
}
