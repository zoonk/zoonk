"use client";

import { type StageCloser } from "@zoonk/core/plans/stage-contract";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type StageWithStops } from "@zoonk/core/view-models/learn/learn-contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { CHIP_CLASS } from "../_components/chip";
import { StageLesson, StageLessons } from "../_components/stage-lessons";
import { useStopTitle } from "../_components/stop-copy";
import { type StopOpen } from "../_components/stop-row";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { canStartStop, getStopKind } from "../session/set-stops";
import { usePageNames } from "../shell/use-page-names";
import { useHome } from "./home-context";

const HEADING_CLASS = "flex items-baseline justify-between gap-3";

const HEADING_NAME_CLASS =
  "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold wrap-anywhere lg:text-xl lg:tracking-tight";

const ALL_STAGES_CLASS = "relative flex shrink-0 items-center text-xs font-medium lg:text-sm";

function AllStagesWords() {
  const { stages } = usePageNames();

  return (
    <>
      {stages}
      <RowChevron />
    </>
  );
}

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
  hasStages,
  subject,
  title,
}: {
  /** False for a quick explanation, which has no plan behind it. */
  hasStages: boolean;
  subject?: string | null;
  title: string;
}) {
  const routes = useLearnRoutes();

  return (
    <div className={HEADING_CLASS} data-slot="stage-heading">
      <h1 className={HEADING_NAME_CLASS}>
        {title}
        {subject && <span className={cn(CHIP_CLASS, "max-w-full")}>{subject}</span>}
      </h1>
      {hasStages && (
        <LearnLink
          className={cn(
            ALL_STAGES_CLASS,
            "hit-area press group/busy focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-[3px]",
          )}
          href={routes.stages}
        >
          <AllStagesWords />
        </LearnLink>
      )}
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

/** A stage's lessons on their way: as many as a stage usually has, each in the room it takes. */
export function StageRowsSkeleton() {
  return (
    <StageLessons aria-hidden="true">
      {["one", "two", "three"].map((row) => (
        <li className="flex h-12 items-center gap-3" key={row}>
          <Skeleton className="size-8 rounded-lg" />
          <Skeleton className="h-3 w-40 rounded-sm" />
        </li>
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
    <StageLessons>
      {ordered.map((stop) => (
        <StageLesson
          done={isLearned(stop)}
          key={stop.key}
          kind={getStopKind(stop)}
          open={stopOpen(stop)}
          picture={stop.picture}
          title={title(stop)}
        />
      ))}
      {closer && <CloserLesson closer={closer} />}
    </StageLessons>
  );
}
