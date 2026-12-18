"use client";

import { Button } from "@zoonk/ui/components/button";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What the learner's rule gives on the practice case, said as the rule changes. */
export function RuleReadout({ children }: { children: React.ReactNode }) {
  return (
    <p aria-live="polite" className="text-muted-foreground flex items-center gap-3 text-lg">
      <RotateCcwIcon aria-hidden="true" className="size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Moves on from a rule without keeping one. */
export function RuleNotNow({ onClick }: { onClick: () => void }) {
  const t = useExtracted();

  return (
    <Button className="self-center" onClick={onClick} variant="ghost">
      {t("Not now")}
    </Button>
  );
}
