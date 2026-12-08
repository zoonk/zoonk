"use client";

import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { BlockMark } from "../session/block-mark";
import { type DayStep } from "../session/session-types";
import { isFinished } from "./today-queue";
import { useStepGettingReady } from "./use-today-copy";

export const ROW_MARK_CLASS = "flex h-5 w-4 shrink-0 items-center justify-center";

/** A block still being written wears the wait as its mark, named by it, with nothing under its title. */
export function RowMark({ block, isNext }: { block: DayStep; isNext: boolean }) {
  const t = useExtracted();
  const isGettingReady = useStepGettingReady();

  return (
    <span
      className={cn(
        ROW_MARK_CLASS,
        isNext &&
          "h-6 group-has-[[data-slot=today-next-connection]+[data-slot=today-next-line]]/row:self-start",
      )}
    >
      {isGettingReady(block) && !isFinished(block) ? (
        <Spinner
          aria-label={t("Getting ready…")}
          className="text-muted-foreground size-3.5"
          data-slot="today-row-writing"
        />
      ) : (
        <BlockMark block={block} />
      )}
    </span>
  );
}
