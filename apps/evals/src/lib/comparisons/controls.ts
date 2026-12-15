import { getBaseLanguage } from "@zoonk/utils/languages";
import { getInputLanguage } from "../case-languages";
import { type Manifest } from "./schemas";

export function matchingControls({
  controls,
  language,
}: {
  controls: Manifest["controls"];
  language: string;
}) {
  const base = getBaseLanguage(language);

  return controls.pairs.filter(
    ({ input }) => (getInputLanguage(input) ?? getInputLanguage(input.call)) === base,
  );
}

export function assertControlLanguages({ cases, controls }: Pick<Manifest, "cases" | "controls">) {
  const languages = new Set(cases.map((item) => item.language));

  const missing = [...languages].filter(
    (language) => matchingControls({ controls, language }).length === 0,
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing planted controls for ${missing.join(", ")}. Add matching cases to the control bank or select covered cases with --case before starting a new comparison.`,
    );
  }
}

export function containsExcerpt(source: unknown, excerpt: string) {
  return (
    typeof source === "string" &&
    (source.includes(excerpt) || source.includes(JSON.stringify(excerpt).slice(1, -1)))
  );
}
