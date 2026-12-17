import { type PathStage, type PathStageEnd } from "@zoonk/core/plans/path-stage-contract";
import { METER_PARTS_CLASS } from "@zoonk/ui/components/meter";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { AHEAD_STEP_CLASS, DaySegment, type DaySegmentState } from "../today/day-segments";
import { KindIcon } from "./kind-tile";
import { DoneMark } from "./status-mark";

const HALO = "shadow-[0_0_0_4px_color-mix(in_oklab,var(--success)_25%,transparent)]";

const SIZE = {
  page: { mark: "size-5", part: "", parts: "h-2.5" },
  story: { mark: "size-10", part: "rounded-sm", parts: "h-4" },
} as const;

type BarSize = keyof typeof SIZE;

/** What ends the stage, drawn as it stands at the path: a fight, a call or a practice, then a check. */
function PathStageEndMark({ end, size }: { end: PathStageEnd; size: BarSize }) {
  const className = SIZE[size].mark;

  if (end.state === "done") {
    return <DoneMark className={className} />;
  }

  if (end.kind === "trickster") {
    return <TricksterFace className={className} />;
  }

  return (
    <KindIcon className={className} kind={end.kind === "call" ? "conversation" : "practice"} />
  );
}

function getPartState({ done, index }: { done: number; index: number }): DaySegmentState {
  if (index < done) {
    return "done";
  }

  return index === done ? "current" : "ahead";
}

/** A part just gained fills over the track, so it can fill in; any other done one is solid. */
function getShare({
  gained,
  share,
  state,
}: {
  gained: boolean;
  share: number;
  state: DaySegmentState;
}): number {
  if (gained) {
    return 1;
  }

  return state === "current" ? share : 0;
}

/**
 * A stage of the plan as one part per lesson, ending in what ends it: done ones filled, the next a
 * ring that fills as far as it's answered (`share`), later ones on the track. On a story screen the
 * parts after `before` were just done: they keep a halo, and `arrives` fills them once. Hidden from
 * assistive tech, since the words beside it say it as one sentence (`usePathStageText`).
 */
export function PathStageBar({
  arrives = false,
  before,
  className,
  share = 0,
  size = "page",
  stage,
}: {
  arrives?: boolean;
  /** Lessons done before the one a story tells. */
  before?: number;
  className?: string;
  share?: number;
  size?: BarSize;
  stage: PathStage;
}) {
  const { end, lessonsDone, lessonsTotal } = stage;
  const look = SIZE[size];

  return (
    <div
      aria-hidden="true"
      className={cn("flex w-full items-center gap-3", className)}
      data-slot="path-stage-bar"
    >
      <div className={cn(METER_PARTS_CLASS, "min-w-0 flex-1 gap-1", look.parts)}>
        {Array.from({ length: lessonsTotal }, (_, index) => {
          const state = getPartState({ done: lessonsDone, index });
          const gained = before !== undefined && state === "done" && index >= before;

          return (
            <DaySegment
              arrives={gained && arrives}
              className={cn(
                look.part,
                (gained || state === "ahead") && AHEAD_STEP_CLASS,
                gained && HALO,
              )}
              key={index}
              share={getShare({ gained, share, state })}
              state={gained ? "ahead" : state}
            />
          );
        })}
      </div>
      {end && <PathStageEndMark end={end} size={size} />}
    </div>
  );
}
