"use client";

import { type LanguageAim, toLanguageAimBand } from "@zoonk/core/language/aims/language-aims";
import { useExtracted } from "next-intl";
import { ChoiceChevron } from "../_components/choice-chevron";
import { ChoicePicker } from "../_components/choice-picker";
import { SettingChoiceList } from "../onboarding/choice-list";
import { useAimWords } from "./use-aim-words";

/** `name` is how the row names its aim when the goal's own aim is a half band in it ("B1+"). */
export type AimOption = { aim: LanguageAim; name?: string };

function AimName({ aim }: { aim: string }) {
  const words = useAimWords();
  const label = words.label(aim);

  return (
    <>
      <span className="font-mono">{aim}</span>
      {label && ` · ${label}`}
    </>
  );
}

/** A tap, a number key or Enter on the highlighted aim picks it; the arrow keys only move. */
export function AimChoices({
  label,
  numberKeys = true,
  onPick,
  options,
  pending,
  value,
}: {
  label: string;
  /** Off where the choices share the screen with other controls. */
  numberKeys?: boolean;
  onPick: (aim: LanguageAim) => void;
  options: readonly AimOption[];
  pending: boolean;
  /** The picked aim, as a band or as the plan names it ("B1+"). */
  value: string | null;
}) {
  return (
    <SettingChoiceList
      choices={options.map((option) => ({
        label: <AimName aim={option.name ?? option.aim} />,
        value: option.aim,
      }))}
      label={label}
      numberKeys={numberKeys}
      onPick={onPick}
      pending={pending}
      value={toLanguageAimBand(value)}
    />
  );
}

/** A sheet on phones and a popover from its trigger on wider screens; picking applies and closes. */
export function AimPicker({
  label,
  onPick,
  options,
  value,
}: {
  label: string;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (aim: LanguageAim) => Promise<boolean>;
  options: readonly AimOption[];
  value: string | null;
}) {
  const t = useExtracted();
  const title = t("How far do you want to go?");

  return (
    <ChoicePicker
      renderChoices={({ pending, pick }) => (
        <AimChoices label={title} onPick={pick} options={options} pending={pending} value={value} />
      )}
      current={toLanguageAimBand(value)}
      trigger={<ChoiceChevron label={label} />}
      onPick={onPick}
      title={title}
    />
  );
}
