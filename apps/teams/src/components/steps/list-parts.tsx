"use client";

import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useFormatter } from "next-intl";

/** A number nobody has to think about, such as no teams, isn't there. */
export function Count({ children, count }: { children: string; count: number }) {
  const format = useFormatter();

  if (count === 0) {
    return null;
  }

  return (
    <span className="flex flex-col gap-1">
      <BigQuantity>{format.number(count)}</BigQuantity>
      <span className="text-muted-foreground text-sm">{children}</span>
    </span>
  );
}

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
