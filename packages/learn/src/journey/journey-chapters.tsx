"use client";

import { type PathCloser, type PathStageEnd } from "@zoonk/core/plans/path-stage-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ChapterMark } from "../_components/chapter-mark";
import { CHIP_CLASS } from "../_components/chip";
import { KindIcon } from "../_components/kind-tile";
import {
  CURRENT_ROW_CLASS,
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { DoneMark, SkippedMark } from "../_components/status-mark";
import { useStopTitle } from "../_components/stop-copy";
import { usePlanScreen } from "../plan/plan-context";
import { useLessonCount } from "../plan/use-bases-texts";
import { FarTopicSheet } from "../topic-outline/far-topic-sheet";
import { useTopicOutlineActions } from "../topic-outline/topic-outline-actions";
import { useWritingLine } from "../topic-outline/use-far-topic-line";
import { ChapterCells } from "./chapter-cells";
import { type JourneyPathLinks } from "./journey-links";
import { type PathChapterView, type PathStageView } from "./path-stages";
import { UnitCallRow } from "./unit-call-row";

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

function isKnown(chapter: PathChapterView): boolean {
  return chapter.skills.length > 0 || chapter.lessonsKnown === chapter.lessonsTotal;
}

/** An exam's subject; where the learner is, the chapter's cells; ahead, how many lessons. */
function ChapterValue({ chapter }: { chapter: PathChapterView }) {
  const t = useExtracted();
  const lessonCount = useLessonCount();
  const { goal } = usePlanScreen();

  if (goal.kind === "exam" && chapter.subject) {
    return <span className={CHIP_CLASS}>{chapter.subject}</span>;
  }

  if (chapter.cells) {
    return <ChapterCells cells={chapter.cells} />;
  }

  if (chapter.state === "done" || chapter.writing) {
    return null;
  }

  return chapter.lessonsDone > 0
    ? t("{done, number} of {total, number}", {
        done: chapter.lessonsDone,
        total: chapter.lessonsTotal,
      })
    : lessonCount(chapter.lessonsTotal);
}

function ChapterContent({ chapter }: { chapter: PathChapterView }) {
  const title = useChapterTitle();
  const writingLine = useWritingLine();
  const current = chapter.state === "current";
  const done = chapter.state === "done";

  return (
    <>
      <ListRowLeading>
        <ChapterMark chapter={chapter} isNext={current} skipped={isKnown(chapter)} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle
            className={cn(
              "wrap-anywhere",
              current && "font-semibold",
              done && "text-muted-foreground",
            )}
          >
            {title(chapter)}
          </ListRowTitle>
          {chapter.writing && !chapter.far && !chapter.chapterId && (
            <ListRowDescription>
              {writingLine({ far: chapter.far, lessons: chapter.lessonsTotal })}
            </ListRowDescription>
          )}
        </ListRowContent>
        <ListRowTrailing>
          <ChapterValue chapter={chapter} />
        </ListRowTrailing>
      </ListRowBody>
    </>
  );
}

function ChapterRow({ chapter, links }: { chapter: PathChapterView; links: JourneyPathLinks }) {
  const title = useChapterTitle();
  const outlineActions = useTopicOutlineActions();
  const current = chapter.state === "current" ? CURRENT_ROW_CLASS : undefined;

  if (chapter.skillId && outlineActions) {
    return (
      <FarTopicSheet
        actions={outlineActions}
        chapterHref={links.chapter}
        lessons={chapter.lessonsTotal}
        skillId={chapter.skillId}
        title={title(chapter)}
        trigger={<button className={LIST_ROW_INTERACTIVE_CLASS} type="button" />}
      >
        <ChapterContent chapter={chapter} />
      </FarTopicSheet>
    );
  }

  if (chapter.skills.length > 0) {
    return (
      <Collapsible>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <ChapterContent chapter={chapter} />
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
      <ListRow className={current}>
        <ChapterContent chapter={chapter} />
      </ListRow>
    );
  }

  return (
    <ListRowLink className={current} end={false} href={links.chapter(chapter.chapterId)}>
      <ChapterContent chapter={chapter} />
    </ListRowLink>
  );
}

type CloserState = PathCloser["state"];

/** Done once every one is, passed over once every one is over and one was skipped. */
function getClosersState(closers: readonly Pick<PathCloser, "state">[]): CloserState {
  if (closers.every((closer) => closer.state === "done")) {
    return "done";
  }

  return closers.every((closer) => closer.state !== "todo") ? "skipped" : "todo";
}

function CloserMark({ kind, state }: Pick<PathCloser, "kind" | "state">) {
  if (state === "done") {
    return <DoneMark />;
  }

  if (state === "skipped") {
    return <SkippedMark />;
  }

  if (kind === "trickster") {
    return <Trickster className="size-4" view="face" />;
  }

  return <KindIcon kind={kind === "call" ? "conversation" : "practice"} />;
}

function useCloserState() {
  const t = useExtracted();

  return (state: CloserState): string => {
    if (state === "done") {
      return t(", done");
    }

    return state === "skipped" ? t(", skipped") : "";
  };
}

function CloserContent({ kind, state }: Pick<PathCloser, "kind" | "state">) {
  const stopTitle = useStopTitle();
  const stateText = useCloserState()(state);

  return (
    <>
      <ListRowLeading>
        <CloserMark kind={kind} state={state} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(state === "done" && "text-muted-foreground")}>
            {stopTitle({ kind, number: null, title: null })}
            {stateText && <span className="sr-only">{stateText}</span>}
          </ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </>
  );
}

/** What closes the chapter's blocks in this stage; a unit's call has its own row, which says who the learner talks to. */
function getOwnClosers(chapter: PathChapterView): readonly PathCloser[] {
  return chapter.unitCall
    ? chapter.closers.filter((closer) => closer.kind !== "call")
    : chapter.closers;
}

/** One row for them, as Today serves them after the chapter's lessons. */
function ClosersRow({ closers }: { closers: readonly PathCloser[] }) {
  const [first] = closers;

  if (!first) {
    return null;
  }

  return (
    <ListRow>
      <CloserContent kind={first.kind} state={getClosersState(closers)} />
    </ListRow>
  );
}

/** What ends a stage; the Trickster's fight opens its intro, so it can be played any time. */
function StageEndRow({ end, links }: { end: PathStageEnd; links: JourneyPathLinks }) {
  if (end.kind === "trickster" && end.planItemId) {
    return (
      <ListRowLink end={false} href={links.challenge(end.planItemId)}>
        <CloserContent kind={end.kind} state={end.state} />
      </ListRowLink>
    );
  }

  return (
    <ListRow>
      <CloserContent kind={end.kind} state={end.state} />
    </ListRow>
  );
}

/** A stage's chapters in path order, each followed by what closes its blocks, then what ends it. */
export function JourneyChapters({
  links,
  stage,
}: {
  links: JourneyPathLinks;
  stage: Pick<PathStageView, "chapters" | "end">;
}) {
  const { chapters, end } = stage;
  // A unit's call ends the stage on its unit's row, when there is one.
  const endsOnUnit = end?.kind === "call" && chapters.some((chapter) => chapter.unitCall);

  return (
    <ListGroup as="ol">
      {chapters.flatMap((chapter) => [
        <li
          aria-current={chapter.state === "current" ? "step" : undefined}
          data-state={chapter.state}
          key={chapter.key}
        >
          <ChapterRow chapter={chapter} links={links} />
        </li>,
        getOwnClosers(chapter).length > 0 && (
          <li key={`${chapter.key}:closers`}>
            <ClosersRow closers={getOwnClosers(chapter)} />
          </li>
        ),
        chapter.unitCall && (
          <li key={`${chapter.key}:call`}>
            <UnitCallRow call={chapter.unitCall} links={links} />
          </li>
        ),
      ])}

      {end && !endsOnUnit && (
        <li>
          <StageEndRow end={end} links={links} />
        </li>
      )}
    </ListGroup>
  );
}
