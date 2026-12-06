"use client";

import { type LanguageAim, toLanguageAimBand } from "@zoonk/core/language/aims/language-aims";
import { useExtracted } from "next-intl";
import { ChoicePicker, useChoicePick } from "../_components/choice-picker";
import { SettingChoiceList } from "../onboarding/choice-list";
import { useAimWords } from "./use-aim-words";

/** `name` is how the row names its aim when the goal's own aim is a half band in it ("B1+"). */
export type AimOption = { aim: LanguageAim; detail?: string; name?: string };

export function AimName({ aim }: { aim: string }) {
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
        description: option.detail,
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

function PickedAimChoices({
  label,
  options,
  value,
}: {
  label: string;
  options: readonly AimOption[];
  value: string | null;
}) {
  const { pending, pick } = useChoicePick();

  return (
    <AimChoices label={label} onPick={pick} options={options} pending={pending} value={value} />
  );
}

/** A sheet on phones and a popover from its trigger on wider screens; picking applies and closes. */
export function AimPicker({
  children,
  onOpen,
  onPick,
  options,
  trigger,
  value,
}: {
  /** What the trigger shows; `trigger` is the element it's drawn as. */
  children: React.ReactNode;
  onOpen?: () => void;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (aim: LanguageAim) => Promise<boolean>;
  options: readonly AimOption[];
  trigger: React.ReactElement;
  value: string | null;
}) {
  const t = useExtracted();
  const title = t("How far do you want to go?");

  return (
    <ChoicePicker
      choices={<PickedAimChoices label={title} options={options} value={value} />}
      current={toLanguageAimBand(value)}
      onOpen={onOpen}
      onPick={onPick}
      title={title}
      trigger={trigger}
    >
      {children}
    </ChoicePicker>
  );
}
