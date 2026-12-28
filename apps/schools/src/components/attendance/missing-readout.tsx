"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";

/** The answer to "Who's missing?" in numbers. */
export function MissingReadout({ missing, of }: { missing: number; of: number }) {
  const t = useExtracted();

  return (
    <span aria-live="polite" className="shrink-0">
      <BigQuantity>
        {t({
          description: "How many students are missing, of how many in the class.",
          message: "{missing, number} of {of, number}",
          values: { missing, of },
        })}
      </BigQuantity>
    </span>
  );
}
