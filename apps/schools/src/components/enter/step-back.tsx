"use client";

import { Button } from "@zoonk/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** To the question before, on this same page. */
export function StepBack({ onBack }: { onBack: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t("Back")}
      edge="start"
      onClick={onBack}
      size="icon-lg"
      type="button"
      variant="ghost"
    >
      <ChevronLeftIcon aria-hidden="true" />
    </Button>
  );
}
