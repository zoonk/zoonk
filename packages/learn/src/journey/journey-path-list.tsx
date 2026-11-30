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
import { ListRowChevronSpace, ROW_FOLD_CLASS } from "../_components/list-group";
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
import { PHASE_END_CLASS, PhaseMark, PhaseName } from "./path-phase-row";
import { findOpenPhase, findOwnChapter, isNamedLikeAChapter } from "./path-phases";
import { PhaseWhen } from "./phase-when";
import { useRoadmapFinish, useRoadmapFinishLater } from "./use-roadmap";

function PhaseColumns({
  byPlace = false,
  nextChapter,
  open,
  phase,
}: {
  byPlace?: boolean;
  nextChapter?: PlanChapterView;
  open: boolean;
  phase: PlanPhaseView;
}) {
  return (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        {nextChapter ? <ChapterMark chapter={nextChapter} isNext /> : <PhaseMark phase={phase} />}
      </span>
      <PathRowBody value={<PhaseWhen className={PHASE_END_CLASS} phase={phase} />}>
        <PhaseName byPlace={byPlace} isNext={Boolean(nextChapter)} open={open} phase={phase} />
      </PathRowBody>
    </>
  );
}

const NESTED_CLASS = "nested-rows flex flex-col pb-2";

function OpenPhaseEvents({ links, phase }: { links: JourneyPathLinks; phase: PlanPhaseView }) {
  return (
    phase.checkpoint && (
      <div className={NESTED_CLASS} data-slot="path-nested">
        <CheckpointRow checkpoint={phase.checkpoint} links={links} phase={phase} />
      </div>
    )
  );
}

function ChapterPhase({
  chapter,
  links,
  open,
  phase,
}: {
  chapter: PlanChapterView & { chapterId: string };
  links: JourneyPathLinks;
  open: boolean;
  phase: PlanPhaseView;
}) {
  const isNext = chapter.state === "current";

  return (
    <li aria-current={phase.state === "current" ? "step" : undefined} data-state={phase.state}>
      <LearnLink
        className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
        data-highlighted={isNext || undefined}
        data-slot="path-row"
        href={links.chapter(chapter.chapterId)}
      >
        {/* The left-out row under it says what this phase's line would. */}
        <PhaseColumns
          nextChapter={isNext ? chapter : undefined}
          open={open}
          phase={{ ...phase, leftOut: [] }}
        />
        <RowChevron />
      </LearnLink>

      {phase.leftOut.length > 0 && (
        <div className={NESTED_CLASS} data-slot="path-nested">
          <LeftOutTopicsRow names={phase.leftOut} />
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
  links,
  open,
  phase,
}: {
  alignChevron: boolean;
  byPlace: boolean;
  links: JourneyPathLinks;
  open: boolean;
  phase: PlanPhaseView;
}) {
  const header = <PhaseColumns byPlace={byPlace} open={open} phase={phase} />;

  if (!canOpenPhase(phase)) {
    return (
      <li aria-current={phase.state === "current" ? "step" : undefined} data-state={phase.state}>
        <div className={PATH_ROW_CLASS} data-slot="path-row">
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
        >
          {header}
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className={ROW_FOLD_CLASS}>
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
  links,
  open,
  phase,
}: {
  alignChevron: boolean;
  links: JourneyPathLinks;
  open: boolean;
  phase: PlanPhaseView;
}) {
  const phaseName = usePhaseName();
  const name = phaseName(phase);
  const own = findOwnChapter({ name, phase });

  if (own) {
    return <ChapterPhase chapter={own} links={links} open={open} phase={phase} />;
  }

  return (
    <ChaptersPhase
      alignChevron={alignChevron}
      byPlace={isNamedLikeAChapter({ name, phase })}

      links={links}
      open={open}
      phase={phase}
    />
  );
}

function FinishItem({ alignChevron }: { alignChevron: boolean }) {
  const t = useExtracted();
  const { goal } = usePlanScreen();
  const finish = useRoadmapFinish();
  const later = useRoadmapFinishLater();

  return (
    <li data-state="finish">
      <div className={PATH_ROW_CLASS} data-slot="path-row">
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
          <span className="font-medium">{goal.displayName}</span>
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

  const toItem = (phase: PlanPhaseView) => (
    <PhaseItem
      alignChevron={alignChevron}
      key={phase.index}
      links={links}
      open={phase.index === openIndex}
      phase={phase}
    />
  );

  return (
    <ol
      aria-label={t("Your path")}
      className="flex flex-col [&>li+li]:border-t"
      data-slot="journey-path-list"
    >
      {beforeFinish.map((phase) => toItem(phase))}
      <FinishItem alignChevron={alignChevron} />
      {afterExam.map((phase) => toItem(phase))}
    </ol>
  );
}
