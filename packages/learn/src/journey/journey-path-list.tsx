"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChapterMark } from "../_components/chapter-mark";
import { LearnLink } from "../learn-link";
import { usePlanScreen } from "../plan/plan-context";
import { usePhaseName } from "../plan/use-phase-name";
import { ChapterCells } from "./chapter-cells";
import { JourneyChapters } from "./journey-chapters";
import { type JourneyPathLinks } from "./journey-links";
import {
  CheckpointRow,
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "./journey-phase-events";
import { PhaseName } from "./path-phase-row";
import {
  type PathChapterView,
  type PathPhaseView,
  findOwnChapter,
  getPhaseMark,
  isNamedLikeAChapter,
  listWalkedPhases,
} from "./path-phases";
import { PhaseNode, RailProvider, findPlacePhase, railProps, usePhaseRail } from "./rail";

type PhaseItemProps = { edge?: "start"; links: JourneyPathLinks; phase: PathPhaseView };

/** A phase that is one chapter: its row opens the chapter, and its challenge follows it. */
function ChapterPhase({
  chapter,
  edge,
  links,
  phase,
}: PhaseItemProps & { chapter: PathChapterView & { chapterId: string } }) {
  const isNext = chapter.state === "current";
  const rail = usePhaseRail(phase);
  const isCurrent = phase.state === "current";
  const checkpoint = isCurrent ? phase.checkpoint : null;
  const passed = rail === "place" && !isNext;

  return (
    <li aria-current={isCurrent ? "step" : undefined} data-state={phase.state}>
      <LearnLink
        className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
        data-bleed={isNext || undefined}
        data-highlighted={isNext || undefined}
        data-slot="path-row"
        href={links.chapter(chapter.chapterId)}
        {...railProps(passed ? "walked" : rail, edge)}
      >
        <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
          {isNext ? (
            <ChapterMark chapter={chapter} isNext />
          ) : (
            <PhaseNode mark={getPhaseMark(phase)} />
          )}
        </span>
        <PathRowBody value={chapter.cells && <ChapterCells cells={chapter.cells} />}>
          <PhaseName phase={phase} />
        </PathRowBody>
        <RowChevron />
      </LearnLink>

      {checkpoint && <CheckpointRow checkpoint={checkpoint} links={links} phaseRail={rail} />}
    </li>
  );
}

function ChaptersPhase({ byPlace, edge, links, phase }: PhaseItemProps & { byPlace: boolean }) {
  const rail = usePhaseRail(phase);
  const isCurrent = phase.state === "current";

  return (
    <li aria-current={isCurrent ? "step" : undefined} data-state={phase.state}>
      {/* The key remounts the phase when the plan goes on elsewhere, so one opened or shut by
          hand keeps it until then. */}
      <Collapsible defaultOpen={isCurrent} key={isCurrent ? "open" : "shut"}>
        <CollapsibleTrigger
          className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
          data-slot="path-row"
          {...railProps(rail === "place" ? "walked" : rail, edge)}
        >
          <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
            <PhaseNode mark={getPhaseMark(phase)} />
          </span>
          <PathRowBody>
            <PhaseName byPlace={byPlace} phase={phase} />
          </PathRowBody>
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className="-mx-bleed px-bleed">
          <JourneyChapters links={links} phase={phase} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function PhaseItem(props: PhaseItemProps) {
  const { phase } = props;
  const name = usePhaseName()(phase);
  const own = findOwnChapter({ name, phase });

  return own ? (
    <ChapterPhase {...props} chapter={own} />
  ) : (
    <ChaptersPhase {...props} byPlace={isNamedLikeAChapter({ name, phase })} />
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
  const phases = listWalkedPhases(plan.phases);

  return (
    <RailProvider value={{ place: findPlacePhase(phases) }}>
      <ol aria-label={t("Your path")} className="flex flex-col" data-slot="journey-path-list">
        {phases.map((phase, position) => (
          <PhaseItem
            edge={position === 0 ? "start" : undefined}
            key={phase.index}
            links={links}
            phase={phase}
          />
        ))}
        <FinishItem />
      </ol>
    </RailProvider>
  );
}
