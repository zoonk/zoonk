"use client";

import { type ReadingScript, type ScriptChoice } from "@zoonk/utils/reading-script";
import { useExtracted } from "next-intl";
import { ChoiceList } from "../onboarding/choice-list";

/** The scripts a language can be read in, each shown by a word written in it: Здраво, Zdravo. */
export function ScriptChoices({
  choices,
  language,
  onChange,
  readOnly = false,
  value,
}: {
  choices: readonly ScriptChoice[];
  language: string;
  onChange: (script: ReadingScript) => void;
  readOnly?: boolean;
  value: ReadingScript | null;
}) {
  const t = useExtracted();

  return (
    <ChoiceList
      choices={choices.map((choice) => ({
        description: choice.name,
        label: <span lang={`${language}-${choice.code}`}>{choice.sample}</span>,
        value: choice.code,
      }))}
      label={t({
        description:
          "[script-setting] Setting: the alphabet a language such as Serbian is shown in, Cyrillic or Latin",
        message: "Alphabet",
      })}
      numberKeys={false}
      onChange={onChange}
      readOnly={readOnly}
      value={value}
    />
  );
}
