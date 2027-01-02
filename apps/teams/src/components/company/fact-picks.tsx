"use client";

import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
import { FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { LOCALE_LABELS } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useId } from "react";

export function Picks<Value extends string>({
  labels,
  onChange,
  picked,
  values,
}: {
  labels: Readonly<Record<Value, string>>;
  onChange: (picked: Value[]) => void;
  picked: readonly Value[];
  values: readonly Value[];
}) {
  return (
    <ChoiceChips>
      {values.map((value) => (
        <ChoiceChip
          key={value}
          onPressedChange={(isOn) =>
            onChange(isOn ? [...picked, value] : picked.filter((other) => other !== value))
          }
          pressed={picked.includes(value)}
        >
          {labels[value]}
        </ChoiceChip>
      ))}
    </ChoiceChips>
  );
}

/** Courses are written in the first one, so with several it's worth asking which. */
export function MainLanguage({
  languages,
  onChange,
}: {
  languages: CompanyFacts["languages"];
  onChange: (languages: CompanyFacts["languages"]) => void;
}) {
  const t = useExtracted();
  const id = useId();

  if (languages.length < 2) {
    return null;
  }

  return (
    <>
      <FieldLabel htmlFor={id}>{t("Your courses are written in")}</FieldLabel>
      <NativeSelect
        id={id}
        onChange={(event) =>
          onChange(
            languages.toSorted(
              (a, b) => Number(b === event.target.value) - Number(a === event.target.value),
            ),
          )
        }
        value={languages[0]}
      >
        {languages.map((language) => (
          <NativeSelectOption key={language} value={language}>
            {LOCALE_LABELS[language]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </>
  );
}
