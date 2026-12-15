"use client";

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
import { ListRowChevronSpace } from "../_components/list-group";
import { LearnLink } from "../learn-link";
import { usePlanScreen } from "../plan/plan-context";
import { FoldRow } from "../today/today-fold-row";
import { FarTopicSheet } from "../topic-outline/far-topic-sheet";
import { useTopicOutlineActions } from "../topic-outline/topic-outline-actions";
import { useWritingLine } from "../topic-outline/use-far-topic-line";
import { ChapterCells } from "./chapter-cells";
import { ChapterRowMark } from "./chapter-row-mark";
import { getChapterWindow } from "./chapter-window";
import { type JourneyPathLinks } from "./journey-links";
import {
  CheckpointRow,
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "./journey-phase-events";
import { type PathChapterView, type PathPhaseView } from "./path-phases";
import { RailLine, type RailState, getChapterRail, railProps, usePhaseRail } from "./rail";
import { UnitCallRow } from "./unit-call-row";

function getChapterKey(chapter: PathChapterView): string {
  return chapter.chapterId ?? `${chapter.skillId ?? chapter.state}:${chapter.title}`;
}

/** Core leaves the title empty for lessons being written in the goal's own course. */
function useChapterTitle() {
  const t = useExtracted();

  return (chapter: PathChapterView): string => {
    if (chapter.skills.length > 0) {
      return t(
        "{count, plural, one {# chapter you already know} other {# chapters you already know}}",
        { count: chapter.skills.length },
      );
    }

    return chapter.title || t("More lessons");
  };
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

function ChapterRow({
  chapter,
  links,
  rail,
}: {
  chapter: PathChapterView;
  links: JourneyPathLinks;
  rail: RailState | null;
}) {
  const title = useChapterTitle();
  const writingLine = useWritingLine();
  const isNext = chapter.state === "current";
  const outlineActions = useTopicOutlineActions();
  const onRail = railProps(rail);

  const content = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <ChapterRowMark chapter={chapter} onRail={rail !== null} />
      </span>
      <PathRowBody value={chapter.cells && <ChapterCells cells={chapter.cells} />}>
        <span className="font-medium wrap-anywhere">{title(chapter)}</span>
        {chapter.writing && !chapter.far && !chapter.chapterId && (
          <span className="text-muted-foreground text-xs">
            {writingLine({ far: chapter.far, lessons: chapter.lessonsTotal })}
          </span>
        )}
      </PathRowBody>
    </>
  );

  if (chapter.skillId && outlineActions) {
    return (
      <FarTopicSheet
        actions={outlineActions}
        chapterHref={links.chapter}
        lessons={chapter.lessonsTotal}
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

  if (!chapter.chapterId) {
    return (
      <div
        className={PATH_ROW_CLASS}
        data-bleed={(isNext && rail !== null) || undefined}
        data-highlighted={isNext || undefined}
        data-slot="path-row"
        {...onRail}
      >
        {content}
        <ListRowChevronSpace />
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

/** A phase's chapters around the learner's place, the rest behind a fold, and its challenge at the end. */
export function JourneyChapters({
  links,
  phase,
}: {
  links: JourneyPathLinks;
  phase: PathPhaseView;
}) {
  const { chapters, checkpoint } = phase;
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const phaseRail = usePhaseRail(phase);
  const range = getChapterWindow({ states: chapters.map((chapter) => chapter.state) });
  const hidden = chapters.length - (range.end - range.start);

  const rows = chapters.map((chapter, index) => ({
    chapter,
    rail: getChapterRail({ chapters, index, phaseRail }),
  }));

  const shown = showAll ? rows : rows.slice(range.start, range.end);
  const showMoreLabel = useShowMoreLabel({ hidden, showAll });

  return (
    <ul className="flex flex-col" id={listId}>
      {shown.map(({ chapter, rail }) => (
        <Fragment key={getChapterKey(chapter)}>
          <li>
            <ChapterRow chapter={chapter} links={links} rail={rail} />
          </li>
          {chapter.unitCall && (
            <li>
              <UnitCallRow
                call={chapter.unitCall}
                links={links}
                rail={rail === "place" ? "ahead" : rail}
              />
            </li>
          )}
        </Fragment>
      ))}

      {hidden > 0 && (
        <li className="relative">
          <RailLine state={rows.at(-1)?.rail === "walked" ? "walked" : phaseRail && "ahead"} />
          <FoldRow
            controls={listId}
            label={showMoreLabel}
            mark={phaseRail ? "rail" : undefined}
            onToggle={() => setShowAll((open) => !open)}
            open={showAll}
          />
        </li>
      )}

      {checkpoint && (
        <li>
          <CheckpointRow checkpoint={checkpoint} links={links} phaseRail={phaseRail} />
        </li>
      )}
    </ul>
  );
}
