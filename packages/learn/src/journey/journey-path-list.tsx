"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePlanScreen } from "../plan/plan-context";
import { JourneyChapters } from "./journey-chapters";
import { type JourneyPathLinks } from "./journey-links";
import { PATH_ROW_CLASS, PATH_ROW_LEADING_CLASS, PathRowBody } from "./path-rows";
import { PathStageName } from "./path-stage-row";
import { type PathStageView, getPathStageMark } from "./path-stages";
import { PathStageNode, RailProvider, findPlaceStage, railProps, usePathStageRail } from "./rail";

function StageItem({
  edge,
  links,
  stage,
}: {
  edge?: "start";
  links: JourneyPathLinks;
  stage: PathStageView;
}) {
  const rail = usePathStageRail(stage);
  const isCurrent = stage.state === "current";

  return (
    <li aria-current={isCurrent ? "step" : undefined} data-state={stage.state}>
      {/* The key remounts the stage when the plan goes on elsewhere, so one opened or shut by
          hand keeps it until then. */}
      <Collapsible defaultOpen={isCurrent} key={isCurrent ? "open" : "shut"}>
        <CollapsibleTrigger
          className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
          data-slot="path-row"
          {...railProps(rail === "place" ? "walked" : rail, edge)}
        >
          <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
            <PathStageNode mark={getPathStageMark(stage)} />
          </span>
          <PathRowBody>
            <PathStageName stage={stage} />
          </PathRowBody>
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className="-mx-bleed px-bleed">
          <JourneyChapters links={links} stage={stage} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function FinishItem() {
  const { goal, plan } = usePlanScreen();

  return (
    <li data-state="finish">
      <div
        className={PATH_ROW_CLASS}
        data-slot="path-row"
        {...railProps(plan.state === "finished" ? "walked" : "ahead", "end")}
      >
        <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
          <FlagIcon aria-hidden="true" className="bg-background size-4" />
        </span>
        <PathRowBody>
          <span className="font-semibold tracking-[-0.01em]">{goal.displayName}</span>
        </PathRowBody>
      </div>
    </li>
  );
}

export function JourneyPathList({ links }: { links: JourneyPathLinks }) {
  const t = useExtracted();
  const { plan } = usePlanScreen();

  return (
    <RailProvider value={{ place: findPlaceStage(plan.stages) }}>
      <ol aria-label={t("Your path")} className="flex flex-col" data-slot="journey-path-list">
        {plan.stages.map((stage, position) => (
          <StageItem
            edge={position === 0 ? "start" : undefined}
            key={stage.number}
            links={links}
            stage={stage}
          />
        ))}
        <FinishItem />
      </ol>
    </RailProvider>
  );
}
