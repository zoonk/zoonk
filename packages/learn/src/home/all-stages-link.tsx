"use client";

import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { usePageNames } from "../shell/use-page-names";

export const ALL_STAGES_CLASS =
  "relative flex shrink-0 items-center text-xs font-medium lg:text-sm";

export function AllStagesWords() {
  const { stages } = usePageNames();

  return (
    <>
      {stages}
      <RowChevron />
    </>
  );
}

export function AllStagesLink({ className }: { className?: string }) {
  const routes = useLearnRoutes();

  return (
    <LearnLink
      className={cn(
        ALL_STAGES_CLASS,
        "hit-area press group/busy focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-[3px]",
        className,
      )}
      href={routes.stages}
    >
      <AllStagesWords />
    </LearnLink>
  );
}
