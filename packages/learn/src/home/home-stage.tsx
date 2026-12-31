"use client";

import { type StageCloser } from "@zoonk/core/plans/stage-contract";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type StageWithStops } from "@zoonk/core/view-models/learn/learn-contract";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { CHIP_CLASS } from "../_components/chip";
import { StageLesson, StageLessonSkeleton, StageLessons } from "../_components/stage-lessons";
import { useStopTitle } from "../_components/stop-copy";
import { type StopOpen } from "../_components/stop-row";
import { canStartStop, getStopKind } from "../session/set-stops";
import { FrequencyChip } from "../syllabus/frequency-chip";
import { ALL_STAGES_CLASS, AllStagesLink, AllStagesWords } from "./all-stages-link";
import { useHome } from "./home-context";
import { HEADING_CLASS } from "./home-layout";

const HEADING_NAME_CLASS =
  "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold lg:text-xl lg:tracking-tight";

/** With large text, "All stages" goes under a name whose longest word doesn't fit beside it. */
const HEADING_NAME_STYLE: React.CSSProperties = {
  flex: "1 1 min-content",
  overflowWrap: "break-word",
};

/** The heading before the stage is known: its name on the way, and the words every plan shows. */
export function StageHeadingSkeleton() {
  return (
    <div className={HEADING_CLASS} data-slot="stage-heading">
      <span className={cn(HEADING_NAME_CLASS, "gap-x-0")}>
        {/* An empty line of the name's own text, so the words beside it sit where they will. */}
        {"\u200B"}
        <Skeleton className="h-4 w-40 rounded-sm" />
      </span>
      <span className={ALL_STAGES_CLASS}>
        <AllStagesWords />
      </span>
    </div>
  );
}

/** What the page is about, and the way to every stage. */
export function StageHeading({
  askedOften = false,
  hasStages,
  subject,
  title,
}: {
  askedOften?: boolean;
  /** False for a quick explanation, which has no plan behind it. */
  hasStages: boolean;
  subject?: string | null;
  title: string;
}) {
  return (
    <div className={cn(HEADING_CLASS, "flex-wrap")} data-slot="stage-heading">
      <h1 className={HEADING_NAME_CLASS} style={HEADING_NAME_STYLE}>
        {title}
        <FrequencyChip frequency={askedOften ? "high" : null} />
        {subject && <span className={cn(CHIP_CLASS, "max-w-full")}>{subject}</span>}
      </h1>
      {hasStages && <AllStagesLink />}
    </div>
  );
}

function isLearned({ status }: Pick<GoalStop, "status">): boolean {
  return status === "done" || status === "known";
}

function useStopOpen() {
  const { actions } = useHome();

  return (stop: GoalStop): StopOpen | undefined => {
    if (stop.kind === "lesson" && !stop.lessonId) {
      return undefined;
    }

    if (stop.lessonId && isLearned(stop)) {
      return {
        href: actions.lessonAgainHref(stop.lessonId),
        lessonWritten: stop.status === "done",
      };
    }

    return canStartStop(stop) ? actions.open(stop) : undefined;
  };
}

/** A fight or a call the learner passed over stays theirs to play, after the lessons it closes. */
function CloserLesson({ closer }: { closer: StageCloser }) {
  const { actions } = useHome();
  const title = useStopTitle();
  const { kind, planItemId, stopKey } = closer;
  const isFight = kind === "trickster";

  return (
    <StageLesson
      kind={isFight ? "challenge" : "conversation"}
      open={{ start: () => actions.startStop({ fightId: isFight ? planItemId : null, stopKey }) }}
      picture={null}
      title={title({ kind, number: null, title: null })}
    />
  );
}

const LOADING_LESSONS = ["one", "two", "three"];

/** A stage's lessons on their way: as many as a stage usually has, each in the room it takes. */
export function StageRowsSkeleton({ className }: { className?: string }) {
  return (
    <StageLessons aria-hidden="true" className={className} count={LOADING_LESSONS.length}>
      {LOADING_LESSONS.map((lesson) => (
        <StageLessonSkeleton key={lesson} />
      ))}
    </StageLessons>
  );
}

/** A stage's lessons: what follows, then what's learned. `except` is the one the cover shows. */
export function StageRows({ except, stage }: { except?: string; stage: StageWithStops }) {
  const title = useStopTitle();
  const stopOpen = useStopOpen();
  const stops = stage.stops.filter(({ key }) => key !== except);

  const ordered = [
    ...stops.filter((stop) => !isLearned(stop)),
    ...stops.filter((stop) => isLearned(stop)),
  ];

  const closer = stage.closer?.state === "skipped" ? stage.closer : null;

  if (ordered.length === 0 && !closer) {
    return null;
  }

  return (
    <StageLessons count={ordered.length + (closer ? 1 : 0)}>
      {ordered.map((stop) => (
        <StageLesson
          done={isLearned(stop)}
          key={stop.key}
          kind={getStopKind(stop)}
          known={stop.status === "known"}
          open={stopOpen(stop)}
          picture={stop.picture}
          title={title(stop)}
        />
      ))}
      {closer && <CloserLesson closer={closer} />}
    </StageLessons>
  );
}
