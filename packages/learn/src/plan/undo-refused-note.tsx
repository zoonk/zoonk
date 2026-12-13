"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** In Undo's place once the plan moved on since the change: what happened, and that it stays. */
export function UndoRefusedNote({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <p className={cn("text-muted-foreground text-sm", className)} role="status">
      {t({
        description:
          "In place of Undo, after the learner pressed it: their plan changed again after this change (on this device or another), so this change can't be undone on its own.",
        message: "Your plan changed after this, so it can't be undone. Adjust it again instead.",
      })}
    </p>
  );
}
