import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleAlertIcon, FlagIcon, LoaderIcon, LockIcon } from "lucide-react";
import { KindIcon, type LearnKind } from "./kind-tile";

/**
 * `next` is the stop the screen is about, `known` a lesson a test found the learner knows, and the
 * flag the end of a plan.
 */
export type LineStop =
  | { kind: LearnKind; state: "done" | "known" | "later" | "next" | "skipped" }
  | { kind: "flag"; state: "done" };

/** The next stop: ready to start, still being written, failed to open, or closed by a limit. */
export type NextStopState = "failed" | "locked" | "ready" | "waiting";

const NEXT_TONE: Readonly<Record<NextStopState, string>> = {
  failed:
    "bg-warning/12 text-warning-text ring-warning shadow-[0_0_0_8px_color-mix(in_oklab,var(--warning)_18%,transparent)]",
  locked:
    "bg-surface-3/40 text-foreground ring-border shadow-[0_0_0_8px_color-mix(in_oklab,var(--foreground)_5%,transparent)]",
  ready:
    "bg-success/10 text-success-text ring-success shadow-[0_0_0_8px_color-mix(in_oklab,var(--success)_15%,transparent)]",
  waiting:
    "bg-success/10 text-success-text ring-success shadow-[0_0_0_8px_color-mix(in_oklab,var(--success)_15%,transparent)]",
};

const NEXT_ICON_CLASS = "size-8 text-current @max-[20rem]/stops:size-5";

function NextStop({ kind, state }: { kind: LearnKind; state: NextStopState }) {
  return (
    <span
      className={cn(
        "flex aspect-square h-auto w-20 max-w-full items-center justify-center rounded-full ring-2 ring-inset @max-[20rem]/stops:w-12",
        NEXT_TONE[state],
      )}
      data-slot="stops-line-next"
      data-state={state}
    >
      {state === "ready" && <KindIcon className={NEXT_ICON_CLASS} kind={kind} />}
      {state === "waiting" && (
        <LoaderIcon
          aria-hidden="true"
          className={cn(
            NEXT_ICON_CLASS,
            "animation-duration-[2s] animate-spin motion-reduce:animate-none",
          )}
        />
      )}
      {state === "failed" && <CircleAlertIcon aria-hidden="true" className={NEXT_ICON_CLASS} />}
      {state === "locked" && <LockIcon aria-hidden="true" className={NEXT_ICON_CLASS} />}
    </span>
  );
}

/** With more stops than a phone's width holds as marks, the small ones are dots, as they are on a narrow screen. */
const MOST_MARKS = 7;

/** With no next stop, as many as a phone's width holds large. */
const MOST_LARGE = 6;

type StopSize = "dot" | "large" | "small";

const DISC_SIZE: Readonly<Record<Exclude<StopSize, "dot">, string>> = {
  large: "w-12 [&_svg]:size-5 @max-[20rem]/stops:w-7 @max-[20rem]/stops:[&_svg]:size-3.5",
  small: "w-7 [&_svg]:size-3.5 @max-[20rem]/stops:w-2.5 @max-[20rem]/stops:*:hidden",
};

const DISC_TONE: Readonly<Record<Exclude<LineStop["state"], "next">, string>> = {
  done: "bg-success text-background",
  known: "bg-success/15 text-success-text",
  later: "ring-border ring-1 ring-inset",
  skipped: "ring-muted-foreground/50 ring-[1.5px] ring-inset",
};

const DOT_TONE: Readonly<Record<Exclude<LineStop["state"], "next">, string>> = {
  done: "bg-success",
  known: "bg-success/40",
  later: "ring-border ring-1 ring-inset",
  skipped: "ring-muted-foreground/50 ring-1 ring-inset",
};

function StopGlyph({ draws, stop }: { draws: boolean; stop: LineStop }) {
  if (stop.kind === "flag") {
    return <FlagIcon aria-hidden="true" />;
  }

  if (stop.state === "later") {
    return <KindIcon className="text-muted-foreground" kind={stop.kind} />;
  }

  return stop.state === "skipped" ? null : (
    <CheckIcon aria-hidden="true" className={cn(draws && "animate-draw")} />
  );
}

function Stop({
  arrives,
  size,
  state,
  stop,
}: {
  arrives: boolean;
  size: StopSize;
  state: Exclude<LineStop["state"], "next">;
  stop: LineStop;
}) {
  if (size === "dot") {
    return (
      <span
        className={cn("size-2.5 shrink-0 rounded-full", DOT_TONE[state])}
        data-slot="stops-line-stop"
        data-state={state}
      />
    );
  }

  const isLarge = size === "large" && state !== "later";

  return (
    <span
      className={cn(
        "flex aspect-square max-w-full items-center justify-center rounded-full [&_svg]:max-w-2/3",
        DISC_SIZE[isLarge ? "large" : "small"],
        DISC_TONE[state],
        arrives && isLarge && "animate-settle",
      )}
      data-slot="stops-line-stop"
      data-state={state}
    >
      <StopGlyph draws={arrives && !isLarge} stop={stop} />
    </span>
  );
}

function isAhead({ state }: LineStop): boolean {
  return state === "later" || state === "next";
}

/** The path done so far is blue, and fades where it runs on into what the learner hasn't begun. */
function getTrackFill({ from, to }: { from: LineStop; to: LineStop }): string | null {
  if (isAhead(from)) {
    return null;
  }

  return to.state === "later" || (isAhead(to) && from.kind === "flag")
    ? "bg-linear-to-r from-success to-surface-3"
    : "bg-success";
}

function Track({ arrives, fill }: { arrives: boolean; fill: string | null }) {
  return (
    <span className={cn("bg-surface-3 absolute inset-s-[-50%] h-0.5 w-full overflow-hidden")}>
      {fill && (
        <span
          className={cn(
            "absolute inset-0 origin-left",
            fill,
            arrives && "animate-fill [animation-delay:var(--transition-duration-base)]",
          )}
        />
      )}
    </span>
  );
}

function getStopSize(stops: readonly LineStop[]): StopSize {
  if (stops.length > MOST_MARKS) {
    return "dot";
  }

  return stops.some(({ state }) => state === "next") || stops.length > MOST_LARGE
    ? "small"
    : "large";
}

/**
 * A set as a line of stops: done ones are blue checks, a known one a pale check, a skipped one the
 * skip's hollow ring, the next one is large with its kind's mark and later ones are small outlines.
 * With no next stop the line is what was finished, so those stops are the large ones. `onward` lets
 * the path run on past its last stop, `state` is how the next one stands, and `label` says the line
 * to a screen reader ("2 of 4 done"). `arrives` plays the one beat, once: the stop just finished
 * gets its check and the track fills to the one after it.
 */
export function StopsLine({
  arrives = false,
  className,
  label,
  onward = false,
  state = "ready",
  stops,
}: {
  arrives?: boolean;
  className?: string;
  label: string;
  onward?: boolean;
  state?: NextStopState;
  stops: readonly LineStop[];
}) {
  const size = getStopSize(stops);
  const firstAhead = stops.findIndex((stop) => isAhead(stop));
  const reached = firstAhead === -1 ? stops.length : firstAhead;

  return (
    <div
      aria-label={label}
      className={cn("@container/stops flex w-full items-center", className)}
      data-slot="stops-line"
      role="img"
    >
      {stops.map((stop, index) => {
        const previous = stops[index - 1];

        return (
          // oxlint-disable-next-line react/no-array-index-key -- Stops are positions, not items.
          <span className="relative flex min-w-0 flex-1 items-center justify-center" key={index}>
            {onward && index === stops.length - 1 && (
              <span className="from-surface-3 absolute inset-s-1/2 h-0.5 w-1/2 bg-linear-to-r to-transparent rtl:bg-linear-to-l" />
            )}
            {previous && (
              <Track
                arrives={arrives && index === reached}
                fill={getTrackFill({ from: previous, to: stop })}
              />
            )}
            <span className="bg-background relative z-1 flex max-w-[82%] items-center justify-center rounded-full">
              {stop.state === "next" ? (
                <NextStop kind={stop.kind} state={state} />
              ) : (
                <Stop
                  arrives={arrives && index === reached - 1}
                  size={size}
                  state={stop.state}
                  stop={stop}
                />
              )}
            </span>
          </span>
        );
      })}
    </div>
  );
}
