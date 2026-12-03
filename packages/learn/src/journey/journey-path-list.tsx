"use client";

import { type PlanChapterView, type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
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
import { ListRowChevronSpace } from "../_components/list-group";
import { LearnLink } from "../learn-link";
import { usePlanScreen } from "../plan/plan-context";
import { PlanDateText } from "../plan/plan-date-text";
import { usePhaseName } from "../plan/use-phase-name";
import { JourneyChapters, LeftOutTopicsRow, hasPhaseTopics } from "./journey-chapters";
import { type JourneyPathLinks } from "./journey-links";
import {
  CheckpointRow,
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "./journey-phase-events";
import { PHASE_END_CLASS, PhaseName } from "./path-phase-row";
import { findOpenPhase, findOwnChapter, isNamedLikeAChapter } from "./path-phases";
import { PhaseWhen } from "./phase-when";
import {
  PhaseNode,
  RailProvider,
  type RailState,
  findPlacePhase,
  railProps,
  usePhaseRail,
} from "./rail";
import { useRoadmapFinish, useRoadmapFinishLater } from "./use-roadmap";

function PhaseColumns({
  byPlace = false,
  nextChapter,
  phase,
}: {
  byPlace?: boolean;
  nextChapter?: PlanChapterView;
  phase: PlanPhaseView;
}) {
  return (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        {nextChapter ? (
          <ChapterMark chapter={nextChapter} isNext />
        ) : (
          <PhaseNode state={phase.state} />
        )}
      </span>
      <PathRowBody value={<PhaseWhen className={PHASE_END_CLASS} phase={phase} />}>
        <PhaseName byPlace={byPlace} isNext={Boolean(nextChapter)} phase={phase} />
      </PathRowBody>
    </>
  );
}

const NESTED_CLASS = "flex flex-col";

function OpenPhaseEvents({ links, phase }: { links: JourneyPathLinks; phase: PlanPhaseView }) {
  const rail = usePhaseRail(phase);

  return (
    phase.checkpoint && (
      <div className={NESTED_CLASS} data-slot="path-nested">
        <CheckpointRow
          checkpoint={phase.checkpoint}
          links={links}
          phase={phase}
          rail={rail === "walked" ? "walked" : "ahead"}
        />
      </div>
    )
  );
}

/** A phase's own row: walked before the place, the place itself while it's shut. */
function getHeaderRail({ open, rail }: { open: boolean; rail: RailState | null }) {
  return rail === "place" && open ? "walked" : rail;
}

function ChapterPhase({
  chapter,
  edge,
  links,
  open,
  phase,
}: {
  chapter: PlanChapterView & { chapterId: string };
  edge?: "start";
  links: JourneyPathLinks;
  open: boolean;
  phase: PlanPhaseView;
}) {
  const isNext = chapter.state === "current";
  const rail = usePhaseRail(phase);
  const hasMore = phase.leftOut.length > 0 || (open && phase.checkpoint !== null);

  return (
    <li aria-current={phase.state === "current" ? "step" : undefined} data-state={phase.state}>
      <LearnLink
        className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
        data-bleed={isNext || undefined}
        data-highlighted={isNext || undefined}
        data-slot="path-row"
        href={links.chapter(chapter.chapterId)}
        {...railProps(rail === "place" && hasMore ? "walked" : rail, edge)}
      >
        {/* The left-out row under it says what this phase's line would. */}
        <PhaseColumns
          nextChapter={isNext ? chapter : undefined}
          phase={{ ...phase, leftOut: [] }}
        />
        <RowChevron />
      </LearnLink>

      {phase.leftOut.length > 0 && (
        <div className={NESTED_CLASS} data-slot="path-nested">
          <LeftOutTopicsRow names={phase.leftOut} rail={rail === "walked" ? "walked" : "ahead"} />
        </div>
      )}

      {open && <OpenPhaseEvents links={links} phase={phase} />}
    </li>
  );
}

function canOpenPhase(phase: PlanPhaseView): boolean {
  return hasPhaseTopics(phase) || phase.checkpoint !== null;
}

function ChaptersPhase({
  alignChevron,
  byPlace,
  edge,
  links,
  open,
  phase,
}: {
  alignChevron: boolean;
  byPlace: boolean;
  edge?: "start";
  links: JourneyPathLinks;
  open: boolean;
  phase: PlanPhaseView;
}) {
  const rail = usePhaseRail(phase);
  const header = <PhaseColumns byPlace={byPlace} phase={phase} />;

  if (!canOpenPhase(phase)) {
    return (
      <li aria-current={phase.state === "current" ? "step" : undefined} data-state={phase.state}>
        <div className={PATH_ROW_CLASS} data-slot="path-row" {...railProps(rail, edge)}>
          {header}
          {alignChevron && <ListRowChevronSpace />}
        </div>
      </li>
    );
  }

  return (
    <li aria-current={phase.state === "current" ? "step" : undefined} data-state={phase.state}>
      {/* The key remounts the phase when the plan goes on elsewhere, so one opened or shut by
          hand keeps it until then. */}
      <Collapsible defaultOpen={open} key={open ? "open" : "shut"}>
        <CollapsibleTrigger
          className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
          data-slot="path-row"
          {...railProps(getHeaderRail({ open, rail }), edge)}
        >
          {header}
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className="-mx-bleed px-bleed">
          <div className={NESTED_CLASS} data-slot="path-nested">
            <JourneyChapters
              chapters={phase.chapters}
              leftOut={phase.leftOut}
              links={links}
              phase={phase}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function PhaseItem({
  alignChevron,
  edge,
  links,
  open,
  phase,
}: {
  alignChevron: boolean;
  edge?: "start";
  links: JourneyPathLinks;
  open: boolean;
  phase: PlanPhaseView;
}) {
  const phaseName = usePhaseName();
  const name = phaseName(phase);
  const own = findOwnChapter({ name, phase });

  if (own) {
    return <ChapterPhase chapter={own} edge={edge} links={links} open={open} phase={phase} />;
  }

  return (
    <ChaptersPhase
      alignChevron={alignChevron}
      byPlace={isNamedLikeAChapter({ name, phase })}
      edge={edge}
      links={links}
      open={open}
      phase={phase}
    />
  );
}

function FinishItem({ alignChevron, continues }: { alignChevron: boolean; continues: boolean }) {
  const t = useExtracted();
  const { goal, plan } = usePlanScreen();
  const finish = useRoadmapFinish();
  const later = useRoadmapFinishLater();
  const rail = plan.status?.kind === "finished" ? "walked" : "ahead";

  return (
    <li data-state="finish">
      <div
        className={PATH_ROW_CLASS}
        data-slot="path-row"
        {...railProps(rail, continues ? undefined : "end")}
      >
        <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
          <FlagIcon aria-hidden="true" className="size-4" />
        </span>
        <PathRowBody
          value={
            finish ? (
              <PlanDateText className={PHASE_END_CLASS} {...finish} />
            ) : (
              later && <span className={PHASE_END_CLASS}>{t("Later")}</span>
            )
          }
        >
          <span className="font-semibold">{goal.displayName}</span>
        </PathRowBody>
        {alignChevron && <ListRowChevronSpace />}
      </div>
    </li>
  );
}

export function JourneyPathList({ links }: { links: JourneyPathLinks }) {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const openIndex = findOpenPhase(plan.phases);
  const alignChevron = plan.phases.some(canOpenPhase);
  const beforeFinish = plan.phases.filter((phase) => phase.kind !== "afterExam");
  const afterExam = plan.phases.filter((phase) => phase.kind === "afterExam");

  const firstIndex = plan.phases[0]?.index;

  const toItem = (phase: PlanPhaseView) => (
    <PhaseItem
      alignChevron={alignChevron}
      edge={phase.index === firstIndex ? "start" : undefined}
      key={phase.index}
      links={links}
      open={phase.index === openIndex}
      phase={phase}
    />
  );

  return (
    <RailProvider value={{ place: findPlacePhase(plan.phases) }}>
      <ol aria-label={t("Your path")} className="flex flex-col" data-slot="journey-path-list">
        {beforeFinish.map((phase) => toItem(phase))}
        <FinishItem alignChevron={alignChevron} continues={afterExam.length > 0} />
        {afterExam.map((phase) => toItem(phase))}
      </ol>
    </RailProvider>
  );
}
