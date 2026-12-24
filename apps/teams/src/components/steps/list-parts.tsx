"use client";

import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { useExtracted } from "next-intl";

/** Two buttons of which at most one is picked. */
export function YesNo({
  isYes,
  label,
  no,
  onChange,
  yes,
}: {
  /** Null while nobody said. */
  isYes: boolean | null;
  label: string;
  /** “No” when it isn't said, as “Yes” is for the other one. */
  no?: string;
  onChange: (isYes: boolean) => void;
  yes?: string;
}) {
  const t = useExtracted();
  const said = isYes ? "yes" : "no";

  return (
    <RadioChips
      className="shrink-0 self-center"
      label={label}
      onPick={(picked) => onChange(picked === "yes")}
      options={[
        {
          label:
            no ??
            t({ description: "[pass-option] Answers a question with yes or no.", message: "No" }),
          value: "no",
        },
        {
          label:
            yes ??
            t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" }),
          value: "yes",
        },
      ]}
      value={isYes === null ? null : said}
    />
  );
}
