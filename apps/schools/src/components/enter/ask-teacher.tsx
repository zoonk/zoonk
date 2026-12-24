"use client";

import { StepBack } from "@/components/setup/step-back";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { HandIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Where a child goes when only their teacher can let them in. It never says how many tries there were. */
export function AskTeacher({ onBack }: { onBack: () => void }) {
  const t = useExtracted();

  return (
    <div className={cn("bg-background flex min-h-dvh flex-col", FRAME_GUTTER_CLASS)}>
      <header className="flex min-h-16 items-center px-(--page-gutter)">
        <StepBack onBack={onBack} />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-(--page-gutter) pb-32 text-center">
        <span className="flex size-32 items-center justify-center rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <HandIcon aria-hidden="true" className="size-16" strokeWidth={1.5} />
        </span>
        <div role="status">
          <h1 className="max-w-xs text-3xl font-semibold tracking-tight text-balance">
            {t("Put your hand up. Your teacher will let you in.")}
          </h1>
        </div>
      </main>
    </div>
  );
}
