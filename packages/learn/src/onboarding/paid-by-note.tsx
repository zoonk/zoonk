"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCoveredBy } from "../_components/allowance-context";

/** For somebody whose company pays for what they learn alone: who pays, and that it's still only theirs. */
export function PaidByNote({ className }: { className?: string }) {
  const t = useExtracted();
  const company = useCoveredBy();

  return company ? (
    <p className={cn("text-muted-foreground flex items-start gap-2 text-sm", className)}>
      <LockIcon aria-hidden="true" className="mt-0.75 size-3.5 shrink-0" />
      {t({
        description:
          "Under the box where somebody types what they want to learn, when the company they work for pays for it. {company} is that company.",
        message: "{company} pays for this and can’t see it",
        values: { company },
      })}
    </p>
  ) : null;
}
