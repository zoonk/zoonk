"use client";

import { Badge } from "@zoonk/ui/components/badge";
import { cn } from "@zoonk/ui/lib/utils";
import { FileTextIcon, RepeatIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type DayStep } from "../session/session-types";
import { useRemedialLine } from "../session/use-block-copy";

export type BackAgain = { id: string; words: string };

export function useBackAgain(block: DayStep): BackAgain | null {
  const id = useId();
  const words = useRemedialLine()(block);

  return words ? { id, words } : null;
}

/** What a block's title leaves out that a screen reader hears in its name: a draft waiting in it. */
export function useDraftSaved() {
  const t = useExtracted();

  return (block: Pick<DayStep, "hasWritingDraft">): string =>
    block.hasWritingDraft
      ? t({
          description:
            "Read after a writing block's title on Today when the learner has a draft saved, as in “Write the 30-line question, draft saved”.",
          message: ", draft saved",
        })
      : "";
}

function titleMarkClass(isNext: boolean): string {
  return cn("text-muted-foreground ms-1.5 inline-flex align-middle", isNext ? "-mt-0.5" : "-mt-px");
}

/** Why a lesson is back on the day, drawn beside its title; its words are the mark's name. */
export function BackAgainMark({ isNext, reason }: { isNext: boolean; reason: BackAgain }) {
  return (
    <span
      aria-label={reason.words}
      className={titleMarkClass(isNext)}
      data-slot="today-row-back-again"
      id={reason.id}
      role="img"
      title={reason.words}
    >
      <RepeatIcon aria-hidden="true" className="size-4" />
    </span>
  );
}

/** A draft waiting in a writing block, beside its title, seen before the tap on any device. */
export function DraftMark({ isNext }: { isNext: boolean }) {
  const t = useExtracted();

  return (
    <span
      aria-hidden="true"
      className={titleMarkClass(isNext)}
      data-slot="today-row-draft"
      title={t("Your draft is saved")}
    >
      <FileTextIcon className="size-4" />
    </span>
  );
}

/** Work past the day's list: it never counts toward the day's progress. */
export function ExtraTag() {
  const t = useExtracted();

  return (
    <Badge className="font-sans" variant="outline">
      {t({
        description:
          "Tags a row of today's study list the learner added after the day's list, which doesn't count toward the day's progress.",
        message: "Extra",
      })}
    </Badge>
  );
}
