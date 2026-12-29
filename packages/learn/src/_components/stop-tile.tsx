import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleAlertIcon } from "lucide-react";
import { CoverPicture } from "./cover";
import { KindIcon, type LearnKind } from "./kind-tile";

function WritingMark({ kind }: { kind: LearnKind }) {
  return kind === "challenge" ? (
    <TricksterFace className="size-12 [@media(height<36em)]:size-9" />
  ) : (
    <KindIcon className="size-8 [@media(height<36em)]:size-6" kind={kind} />
  );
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
        <WritingMark kind={kind} />
      )}
    </span>
  );
}

const TILE_CLASS =
  "h-44 w-64 max-w-full rounded-3xl [--cover-mark:--spacing(32)] [@media(height<36em)]:h-20 [@media(height<36em)]:w-32 [@media(height<36em)]:rounded-2xl";

/**
 * One activity as a screen's object: the picture its cover has, on its tint. While the activity is
 * written (`writing`), a ring fills around the time left, and the mark turns to a warning when that
 * failed. `label` names the kind where the screen's title doesn't.
 */
export function StopTile({
  className,
  failed = false,
  kind,
  label,
  picture = null,
  writing,
}: {
  className?: string;
  failed?: boolean;
  kind: LearnKind;
  label?: string;
  /** A lesson's own. */
  picture?: LessonIcon | null;
  writing?: StopWritingProgress;
}) {
  if (writing && !failed) {
    return <WritingTile className={className} kind={kind} writing={writing} />;
  }

  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("block max-w-full", className)}
      data-slot="stop-tile"
      data-state={failed ? "failed" : "ready"}
      role={label ? "img" : undefined}
    >
      {failed ? (
        <span
          className={cn(
            "bg-warning/12 text-warning-text flex items-center justify-center",
            TILE_CLASS,
          )}
        >
          <CircleAlertIcon aria-hidden="true" className="size-10 [@media(height<36em)]:size-7" />
        </span>
      ) : (
        <CoverPicture
          className={TILE_CLASS}
          subject={kind === "lesson" ? { kind, picture } : { kind }}
        />
      )}
    </span>
  );
}
