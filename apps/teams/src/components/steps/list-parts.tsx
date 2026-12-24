"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Toggle } from "@zoonk/ui/components/toggle";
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
  return (
    <span aria-label={label} className="flex shrink-0 gap-2 self-center" role="group">
      <Toggle onPressedChange={() => onChange(false)} pressed={isYes === false} variant="outline">
        {no}
      </Toggle>
      <Toggle onPressedChange={() => onChange(true)} pressed={isYes === true} variant="outline">
        {yes}
      </Toggle>
    </span>
  );
}
