import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { LEVELS_PER_COLOR } from "@zoonk/utils/belt-level";
import { type ReactNode } from "react";

export const BELT_MARK_CLASS = "w-[22px]";

export const LEVEL_BOX_CLASS =
  "text-compact -ms-2 h-9 shrink-0 items-center px-2 whitespace-nowrap";

/**
 * The level's room: as wide as the highest level, so the bar's end sits in one place for every
 * level and while the learner loads. The bar shows only under `lg`, where there's no room for the
 * word "Level"; its spoken name says it. The mark and its number (`children`) end where the room
 * does.
 */
export function LevelRoom({ children }: { children?: ReactNode }) {
  return (
    <span className="grid tabular-nums *:col-start-1 *:row-start-1 *:flex *:items-center *:gap-1.5">
      <span aria-hidden="true" className="invisible">
        <span className={cn(BELT_MARK_CLASS, "shrink-0")} />
        {LEVELS_PER_COLOR}
      </span>

      {children && <span className="justify-self-end">{children}</span>}
    </span>
  );
}

/** The level's room, kept while the learner loads so the bar's end doesn't move when it arrives. */
export function PendingLevel() {
  return (
    <span aria-hidden="true" className={cn(LEVEL_BOX_CLASS, "signed-in:flex hidden")}>
      <LevelRoom>
        <Skeleton as="span" className="h-3 w-10 rounded-sm" />
      </LevelRoom>
    </span>
  );
}
