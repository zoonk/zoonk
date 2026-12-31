"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";

/** The answer to "Who's away?" in one number. */
export function AwayReadout({ away, of }: { away: number; of: number }) {
  const t = useExtracted();

  return (
    <span aria-live="polite" className="shrink-0">
      <span aria-hidden="true">
        <BigQuantity>{t("{count, number}", { count: away })}</BigQuantity>
      </span>
      <span className="sr-only">
        {t({
          description:
            "Said by a screen reader: how many students are away, of how many in the class.",
          message: "{away, number} of {of, number} away",
          values: { away, of },
        })}
      </span>
    </span>
  );
}
