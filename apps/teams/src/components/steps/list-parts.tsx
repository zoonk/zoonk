"use client";

import { RadioChips } from "@zoonk/learn/_components/choice-chips";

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
  no: string;
  onChange: (isYes: boolean) => void;
  yes: string;
}) {
  const said = isYes ? "yes" : "no";

  return (
    <RadioChips
      className="shrink-0 self-center"
      label={label}
      onPick={(picked) => onChange(picked === "yes")}
      options={[
        { label: no, value: "no" },
        { label: yes, value: "yes" },
      ]}
      value={isYes === null ? null : said}
    />
  );
}
