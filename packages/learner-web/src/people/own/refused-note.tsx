"use client";

import { FieldError } from "@zoonk/ui/components/field";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useOwnPage } from "./own-page-context";

const SLOT = "refused-note";

/** Whether these very words were refused. Changing them takes the mark off. */
export function useIsRefused(value: string | null | undefined): boolean {
  const { refused } = useOwnPage();
  return Boolean(value) && refused.includes(value?.trim() ?? "");
}

/** The first one may be out of sight in a long sheet. */
function showFirst(note: HTMLElement | null) {
  if (note && note.ownerDocument.querySelector(`[data-slot=${SLOT}]`) === note) {
    note.parentElement?.scrollIntoView({ block: "center" });
  }
}

/** Under the words that can't be public. */
export function RefusedNote({ className, ...props }: { className?: string; id?: string }) {
  const t = useExtracted();

  return (
    <FieldError
      className={cn("text-compact leading-4", className)}
      data-slot={SLOT}
      ref={showFirst}
      {...props}
    >
      {t({
        description:
          "Under words somebody wrote for their public page, such as an insult, that break the rules.",
        message: "These words can’t go on a public page.",
      })}
    </FieldError>
  );
}
