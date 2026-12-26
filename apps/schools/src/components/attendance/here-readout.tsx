"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";

export function HereReadout({ here, of }: { here: number; of: number }) {
  const t = useExtracted();

  return (
    <span aria-live="polite" className="shrink-0">
      <BigQuantity>
        {t({
          description: "How many students are here, of how many in the class.",
          message: "{here, number} of {of, number}",
          values: { here, of },
        })}
      </BigQuantity>
    </span>
  );
}
