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
import { useExtracted } from "next-intl";
import { Fragment, useId, useState } from "react";
import { LearnLink } from "../learn-link";
import { usePlanScreen } from "../plan/plan-context";
import { useLeftOutTopicsLabel } from "../syllabus/left-out-topics";
import { TopicMark } from "../syllabus/topic-mark";
import { FoldRow } from "../today/today-fold-row";
import { FarTopicSheet } from "../topic-outline/far-topic-sheet";
import { useTopicOutlineActions } from "../topic-outline/topic-outline-actions";
import { ChapterRowMark } from "./chapter-row-mark";
import { getChapterWindow } from "./chapter-window";
import { type JourneyPathLinks } from "./journey-links";
import {
  CheckpointRow,
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "./journey-phase-events";
import { RailLine, type RailState, getChapterRail, railProps, usePhaseRail } from "./rail";
import { UnitCallRow } from "./unit-call-row";

const NO_PHASE = { index: -1, state: "upcoming" } as const;

function getChapterKey(chapter: PlanChapterView): string {
  return chapter.chapterId ?? `${chapter.writing ? "writing" : "settled"}:${chapter.title}`;
}

/** Core leaves the title empty for lessons being written in the goal's own course. */
export function useChapterTitle() {
  const t = useExtracted();

  return (chapter: PlanChapterView): string => {
    if (chapter.skills.length > 0) {
      return t(
        "{count, plural, one {# chapter you already know} other {# chapters you already know}}",
        { count: chapter.skills.length },
      );
    }

    return chapter.title || t("More lessons");
  };
}

function getUnitCallRail({
  chapter,
  phaseRail,
}: {
  chapter: PlanChapterView;
  phaseRail: RailState | null;
}): RailState | null {
  const rail = getChapterRail({ phaseRail, state: chapter.state });
  return rail === "place" ? "ahead" : rail;
}

function isWritingAhead(chapter: PlanChapterView): boolean {
  return chapter.writing && !chapter.far && chapter.skills.length === 0;
}

/** Names under a fold, read and never tapped. */
export function FoldedNames({ names }: { names: readonly string[] }) {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-1 pb-2 pl-7 text-sm">
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}

/** Whether the list would name any chapter: lessons being written right now aren't rows yet. */
export function hasListedChapters(chapters: readonly PlanChapterView[]): boolean {
  return chapters.some((chapter) => !isWritingAhead(chapter));
}

/** The chapters the list names, in order. */
export function getListedChapters(chapters: readonly PlanChapterView[]): PlanChapterView[] {
  return chapters.filter((chapter) => !isWritingAhead(chapter));
}

export function hasPhaseTopics(phase: Pick<PlanPhaseView, "chapters" | "leftOut">): boolean {
  return hasListedChapters(phase.chapters) || phase.leftOut.length > 0;
}

function ChapterRow({
  chapter,
  isNext,
  links,
  rail,
}: {
  chapter: PlanChapterView;
  isNext: boolean;
  links: JourneyPathLinks | null;
  rail: RailState | null;
}) {
  const title = useChapterTitle();
  const outlineActions = useTopicOutlineActions();
  const onRail = railProps(getChapterRail({ phaseRail: rail, state: chapter.state }));

  const content = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <ChapterRowMark chapter={chapter} isNext={isNext} onRail={rail !== null} />
      </span>
      <PathRowBody>
        <span
          className={cn("line-clamp-2 font-medium", chapter.writing && "text-muted-foreground")}
        >
          {title(chapter)}
        </span>
      </PathRowBody>
    </>
  );

  if (links && chapter.writing && chapter.skillId && outlineActions) {
    return (
      <FarTopicSheet
        actions={outlineActions}
        chapterHref={links.chapter}
        lessons={chapter.plannedLessons}
        nextDate={chapter.nextDate}
        skillId={chapter.skillId}
        title={title(chapter)}
        trigger={
          <button
            className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
            data-slot="path-row"
            type="button"
            {...onRail}
          />
        }
      >
        {content}
        <RowChevron />
      </FarTopicSheet>
    );
  }

  if (chapter.skills.length > 0) {
    return (
      <Collapsible>
        <CollapsibleTrigger
          className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
          data-slot="path-row"
          {...onRail}
        >
          {content}
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <FoldedNames names={chapter.skills} />
        </CollapsibleContent>
      </Collapsible>
    );
  }

  if (!links || !chapter.chapterId) {
    return (
      <div className={PATH_ROW_CLASS} data-slot="path-row" {...onRail}>
        {content}
      </div>
    );
  }

  return (
    <LearnLink
      className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
      data-bleed={(isNext && rail !== null) || undefined}
      data-highlighted={isNext || undefined}
      data-slot="path-row"
      href={links.chapter(chapter.chapterId)}
      {...onRail}
    >
      {content}
      <RowChevron />
    </LearnLink>
  );
}

function useShowMoreLabel({ hidden, showAll }: { hidden: number; showAll: boolean }) {
  const t = useExtracted();
  const { goal } = usePlanScreen();

  if (goal.kind === "language") {
    return showAll
      ? t("Show fewer units")
      : t("{count, plural, one {# more unit} other {# more units}}", { count: hidden });
  }

  return showAll
    ? t("Show fewer chapters")
    : t("{count, plural, one {# more chapter} other {# more chapters}}", { count: hidden });
}

/**
 * The topics the plan's date leaves out of a phase or a module, folded under one row that names
 * them. Under a list's rows rather than the path's, it takes their height (`min-h-control`).
 */
export function LeftOutTopicsRow({
  className,
  names,
  rail = null,
}: {
  className?: string;
  names: readonly string[];
  rail?: RailState | null;
}) {
  const label = useLeftOutTopicsLabel();

  return (
    <Collapsible>
      <CollapsibleTrigger
        className={cn(PATH_ROW_CLASS, "hover:bg-muted/70", className)}
        data-slot="path-row"
        {...railProps(rail)}
      >
        <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
          <TopicMark mark={{ kind: "notPlanned" }} />
        </span>
        <PathRowBody>
          <span className="text-muted-foreground font-medium">{label(names.length)}</span>
        </PathRowBody>
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <FoldedNames names={names} />
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Without `links` the rows only say what's there, every one of them, and none opens anything. With
 * them, the `phase`'s challenge ends the list.
 */
export function JourneyChapters({
  chapters,
  leftOut,
  links,
  phase,
}: {
  chapters: PlanChapterView[];
  leftOut?: readonly string[];
  links: JourneyPathLinks | null;
  phase: PlanPhaseView | null;
}) {
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const phaseRail = usePhaseRail(phase ?? NO_PHASE);
  const aheadRail = phaseRail === "walked" ? "walked" : phaseRail && "ahead";
  const rows = chapters.filter((chapter) => !isWritingAhead(chapter));

  const range = links
    ? getChapterWindow({ states: rows.map((chapter) => chapter.state) })
    : { end: rows.length, start: 0 };

  const hidden = rows.length - (range.end - range.start);
  const shown = showAll ? rows : rows.slice(range.start, range.end);
  const showMoreLabel = useShowMoreLabel({ hidden, showAll });

  return (
    <ul className="flex flex-col" id={listId}>
      {shown.map((chapter) => (
        <Fragment key={getChapterKey(chapter)}>
          <li>
            <ChapterRow
              chapter={chapter}
              isNext={chapter.state === "current"}
              links={links}
              rail={phaseRail}
            />
          </li>
          {chapter.unitCall && (
            <li>
              <UnitCallRow
                call={chapter.unitCall}
                links={links}
                rail={getUnitCallRail({ chapter, phaseRail })}
              />
            </li>
          )}
        </Fragment>
      ))}

      {hidden > 0 && (
        <li className="relative">
          <RailLine state={aheadRail} />
          <FoldRow
            controls={listId}
            label={showMoreLabel}
            onToggle={() => setShowAll((open) => !open)}
            open={showAll}
          />
        </li>
      )}

      {leftOut && leftOut.length > 0 && (
        <li>
          <LeftOutTopicsRow names={leftOut} rail={aheadRail} />
        </li>
      )}

      {phase?.checkpoint && links && (
        <li>
          <CheckpointRow
            checkpoint={phase.checkpoint}
            links={links}
            phase={phase}
            rail={aheadRail}
          />
        </li>
      )}
    </ul>
  );
}
