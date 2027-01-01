"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { TermSelect } from "../marks/term-select";

/** Which term the numbers are of, where there's more than one to pick. */
export function TermPicker({
  label,
  languages,
  picking: { isOpening, pick, picked },
  terms,
}: {
  label: string;
  languages: string[];
  picking: {
    isOpening: boolean;
    pick: (next: { termKey: string }) => void;
    picked: { termKey: string };
  };
  terms: Results["terms"];
}) {
  const language = useAppLocale();

  return terms.length > 1 ? (
    <TermSelect
      isOpening={isOpening}
      label={label}
      onPick={pick}
      termKey={picked.termKey}
      terms={terms.map(({ key, name }) => ({ key, name: readName({ language, languages, name }) }))}
    />
  ) : null;
}
