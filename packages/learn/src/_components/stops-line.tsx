import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleAlertIcon, LoaderIcon, LockIcon } from "lucide-react";
import { KindIcon, type LearnKind } from "./kind-tile";

export type LineStop = { done: boolean; kind: LearnKind };

/**
 * The next stop: ready to start, still being written, failed to open, closed by a limit, or `later`,
 * a stop of another day, drawn in neutral.
 */
export type NextStopState = "failed" | "later" | "locked" | "ready" | "waiting";

const NEXT_TONE: Readonly<Record<NextStopState, string>> = {
  failed:
    "bg-warning/12 text-warning-text ring-warning shadow-[0_0_0_8px_color-mix(in_oklab,var(--warning)_18%,transparent)]",
  later:
    "bg-surface-3/40 text-foreground ring-border shadow-[0_0_0_8px_color-mix(in_oklab,var(--foreground)_5%,transparent)]",
  locked:
    "bg-surface-3/40 text-foreground ring-border shadow-[0_0_0_8px_color-mix(in_oklab,var(--foreground)_5%,transparent)]",
  ready:
    "bg-success/10 text-success-text ring-success shadow-[0_0_0_8px_color-mix(in_oklab,var(--success)_15%,transparent)]",
  waiting:
    "bg-success/10 text-success-text ring-success shadow-[0_0_0_8px_color-mix(in_oklab,var(--success)_15%,transparent)]",
};

const NEXT_ICON_CLASS = "size-8 text-current [@media(width<20em)]:size-5";

function NextStop({ kind, state }: { kind: LearnKind; state: NextStopState }) {
  return (
    <span
      className={cn(
        "flex size-20 shrink-0 items-center justify-center rounded-full ring-2 ring-inset [@media(width<20em)]:size-12",
        NEXT_TONE[state],
      )}
      data-slot="stops-line-next"
      data-state={state}
    >
      {(state === "ready" || state === "later") && (
        <KindIcon className={NEXT_ICON_CLASS} kind={kind} />
      )}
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

function SmallStop({ arrives, dense, stop }: { arrives: boolean; dense: boolean; stop: LineStop }) {
  if (dense) {
    return (
      <span
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          stop.done ? "bg-success" : "ring-border ring-1 ring-inset",
        )}
        data-slot="stops-line-stop"
      />
    );
  }

  if (stop.done) {
    return (
      <span
        className="bg-success text-background flex size-7 shrink-0 items-center justify-center rounded-full [@media(width<20em)]:size-2.5 [@media(width<20em)]:*:hidden"
        data-slot="stops-line-stop"
      >
        <CheckIcon aria-hidden="true" className={cn("size-3.5", arrives && "animate-draw")} />
      </span>
    );
  }

  return (
    <span
      className="ring-border flex size-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset [@media(width<20em)]:size-2.5 [@media(width<20em)]:*:hidden"
      data-slot="stops-line-stop"
    >
      <KindIcon className="text-muted-foreground size-3.5" kind={stop.kind} />
    </span>
  );
}

function Track({ arrives, done, dense }: { arrives: boolean; dense: boolean; done: boolean }) {
  return (
    <span
      className={cn(
        "bg-surface-3 relative h-0.5 flex-1 overflow-hidden",
        dense ? "min-w-1" : "min-w-2",
      )}
    >
      {done && (
        <span
          className={cn(
            "bg-success absolute inset-0 origin-left",
            arrives && "animate-fill [animation-delay:var(--transition-duration-base)]",
          )}
        />
      )}
    </span>
  );
}

/**
 * The day as a line of stops: done ones are blue checks, the next one is large with its kind's
 * mark, and later ones are small outlines. `next` is the index of the stop the screen is about, and
 * `state` how it stands. `label` says the same to a screen reader ("2 of 5 done today"). `arrives`
 * plays the one beat, once: the stop just finished gets its check and the track fills to the next.
 */
export function StopsLine({
  arrives = false,
  className,
  label,
  next,
  state = "ready",
  stops,
}: {
  arrives?: boolean;
  className?: string;
  label: string;
  next: number;
  state?: NextStopState;
  stops: readonly LineStop[];
}) {
  const dense = stops.length > MOST_MARKS;

  return (
    <div
      aria-label={label}
      className={cn("flex w-full items-center", className)}
      data-slot="stops-line"
      role="img"
    >
      {stops.map((stop, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- Stops are positions, not items.
        <span className="contents" key={index}>
          {index > 0 && (
            <Track
              arrives={arrives && index === next}
              dense={dense}
              done={Boolean(stops[index - 1]?.done)}
            />
          )}
          {index === next ? (
            <NextStop kind={stop.kind} state={state} />
          ) : (
            <SmallStop arrives={arrives && index === next - 1} dense={dense} stop={stop} />
          )}
        </span>
      ))}
    </div>
  );
}
