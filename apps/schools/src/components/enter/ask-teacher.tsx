"use client";

import { StepBack } from "@/components/setup/step-back";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { HandUp } from "./hand-up";

/**
 * Where a child goes when only their teacher can let them in. It never says how many tries there were, nor
 * why a school left.
 */
export function AskTeacher({ hasLeft = false, onBack }: { hasLeft?: boolean; onBack: () => void }) {
  const t = useExtracted();

  return (
    <div className={cn("bg-background flex min-h-dvh flex-col", FRAME_GUTTER_CLASS)}>
      <header className="flex min-h-16 items-center px-(--page-gutter)">
        <StepBack onBack={onBack} />
      </header>
      <main className="flex flex-1 flex-col px-(--page-gutter) pb-32">
        <HandUp>
          {hasLeft
            ? t("Your school isn’t using Zoonk right now. Ask your teacher.")
            : t("Put your hand up. Your teacher will let you in.")}
        </HandUp>
      </main>
    </div>
  );
}
