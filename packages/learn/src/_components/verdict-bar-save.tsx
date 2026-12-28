"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { CalendarIcon, CheckIcon, NotebookPenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { VERDICT_END_CLASS } from "./verdict-bar-end";

export type VerdictSave = "fixed" | "later" | "pending" | "saved";

const SAVE_ICON: Readonly<Record<VerdictSave, typeof CheckIcon>> = {
  fixed: CheckIcon,
  later: CalendarIcon,
  pending: NotebookPenIcon,
  saved: NotebookPenIcon,
};

function useSaveWords(save: VerdictSave): { name: string; word: string } {
  const t = useExtracted();

  if (save === "fixed") {
    return {
      name: t("{count, plural, one {# mistake fixed} other {# mistakes fixed}}", { count: 1 }),
      word: t({
        description: "[mistake-status] One word at a verdict's end: this mistake is fixed.",
        message: "Fixed",
      }),
    };
  }

  if (save === "later") {
    return {
      name: t({
        description:
          "After a right answer to a question the learner missed earlier the same day. A mistake is fixed only by a right answer on a later day.",
        message: "This question comes back another day to make sure.",
      }),
      word: t("Tomorrow"),
    };
  }

  return {
    name: t({
      description:
        "“your mistakes” is the learner's Mistakes notebook, in lowercase as in the English.",
      message: "Saved to your mistakes",
    }),
    word: t({
      description:
        "[item-status] One word at a verdict's end: this miss was saved to the Mistakes notebook.",
      message: "Saved",
    }),
  };
}

/**
 * What the answer did to the notebook, as its mark and one word: a miss is saved, a right answer
 * fixes it, and one on the day of the miss waits for another day. `pending` keeps the mark's room
 * empty until the save is known, so its arrival moves nothing and is never read out on its own.
 * Beside a long verdict the word gives way and the glyph stays.
 */
export function VerdictBarSave({ save }: { save: VerdictSave }) {
  const { name, word } = useSaveWords(save);
  const Icon = SAVE_ICON[save];

  return (
    <p
      aria-live="off"
      className={cn(
        VERDICT_END_CLASS,
        "flex h-4 min-w-4 flex-[0_1000_auto] flex-wrap justify-end gap-x-1.5 gap-y-4 overflow-hidden leading-4",
        save === "pending" && "invisible",
      )}
      data-slot="verdict-save"
      data-verdict-end=""
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span aria-hidden="true">{word}</span>
      {save !== "pending" && <span className="sr-only">{name}</span>}
    </p>
  );
}
