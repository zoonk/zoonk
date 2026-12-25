import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleAlertIcon } from "lucide-react";
import { KindIcon, type LearnKind, kindTintClass } from "./kind-tile";

const MARK_CLASS = "size-10 [@media(height<36em)]:size-7";
const WRITING_MARK_CLASS = "size-8 [@media(height<36em)]:size-6";

function TileMark({
  failed,
  kind,
  writing,
}: {
  failed: boolean;
  kind: LearnKind;
  writing: boolean;
}) {
  if (failed) {
    return <CircleAlertIcon aria-hidden="true" className={MARK_CLASS} />;
  }

  if (kind === "challenge") {
    return (
      <TricksterFace
        className={
          writing ? "size-12 [@media(height<36em)]:size-9" : "size-16 [@media(height<36em)]:size-11"
        }
      />
    );
  }

  return <KindIcon className={writing ? WRITING_MARK_CLASS : MARK_CLASS} kind={kind} />;
}

const RING_RADIUS = 42;

/** An activity being written: what the wait is called, how far it got (0–100) and how long is left. */
export type StopWritingProgress = {
  label: string;
  time: { duration: string; words: string } | null;
  value: number;
};

/**
 * An activity being written: about how long is left, inside a ring that fills as the writing goes,
 * and its mark for the last seconds. The ring takes the tile's place, so the tile that replaces it
 * once it's written stands where it did.
 */
function WritingTile({
  className,
  kind,
  writing: { label, time, value },
}: {
  className?: string;
  kind: LearnKind;
  writing: StopWritingProgress;
}) {
  return (
    <span
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(value)}
      aria-valuetext={time?.words}
      className={cn(
        "relative flex size-22 items-center justify-center [@media(height<36em)]:size-16",
        className,
      )}
      data-slot="stop-tile"
      data-state="writing"
      role="progressbar"
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full -rotate-90 rtl:-scale-y-100"
        viewBox="0 0 88 88"
      >
        <circle
          className="stroke-surface-3"
          cx="44"
          cy="44"
          fill="none"
          r={RING_RADIUS}
          strokeWidth="3"
        />
        <circle
          className="stroke-success duration-base transition-[stroke-dashoffset] ease-out motion-reduce:transition-none"
          cx="44"
          cy="44"
          fill="none"
          pathLength={100}
          r={RING_RADIUS}
          strokeDasharray="100"
          strokeDashoffset={100 - value}
          strokeLinecap="round"
          strokeWidth="3"
        />
      </svg>
      {time ? (
        <BigQuantity className="text-2xl [@media(height<36em)]:text-lg">
          {time.duration}
        </BigQuantity>
      ) : (
        <TileMark failed={false} kind={kind} writing />
      )}
    </span>
  );
}

/** The Trickster brings his own colors, so he stands on plain ground. */
function getTone({ failed, kind }: { failed: boolean; kind: LearnKind }): string {
  if (failed) {
    return "bg-warning/12 text-warning-text";
  }

  return kind === "challenge" ? "bg-muted" : kindTintClass(kind);
}

/**
 * One activity as a screen's object: its kind's mark, large on its hue. While the activity is
 * written (`writing`), a ring fills around the time left, and the mark turns to a warning when that
 * failed. `label` names the kind where the screen's title doesn't.
 */
export function StopTile({
  className,
  failed = false,
  kind,
  label,
  writing,
}: {
  className?: string;
  failed?: boolean;
  kind: LearnKind;
  label?: string;
  writing?: StopWritingProgress;
}) {
  if (writing && !failed) {
    return <WritingTile className={className} kind={kind} writing={writing} />;
  }

  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn(
        "flex size-24 items-center justify-center rounded-2xl [@media(height<36em)]:size-16",
        getTone({ failed, kind }),
        className,
      )}
      data-slot="stop-tile"
      data-state={failed ? "failed" : "ready"}
      role={label ? "img" : undefined}
    >
      <TileMark failed={failed} kind={kind} writing={false} />
    </span>
  );
}
