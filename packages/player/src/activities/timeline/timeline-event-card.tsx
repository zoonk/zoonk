"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Check, GripVertical, Minus, Plus, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Ref, useId, useRef } from "react";
import { ACTIVITY_BOX_CLASS, ACTIVITY_LINE_CLASS } from "../_components/activity-canvas";
import { moveYear, yearsBetween } from "./timeline-scale";
import { type TimelineAxis } from "./use-timeline-axis";

export const CARD_LEFT = 96;

export type TrackEvent = {
  guess: number;
  id: string;
  isRevealed: boolean;
  label: string;
  result: "correct" | "incorrect" | null;
  year: number;
};

/** An event the learner never placed (or placed on its year) has no guess to compare. */
export function hasShownGuess(event: TrackEvent): boolean {
  return event.isRevealed && event.guess !== event.year;
}

const KEY_STEPS: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -1,
  PageDown: 10,
  PageUp: -10,
};

function keyedYear({
  axis,
  key,
  step,
  year,
}: {
  axis: TimelineAxis;
  key: string;
  step: number;
  year: number;
}) {
  if (key === "Home") {
    return axis.start;
  }

  if (key === "End") {
    return axis.end;
  }

  const steps = KEY_STEPS[key];
  return steps === undefined ? null : moveYear({ axis, by: steps * step, year });
}

function ResultIcon({ result }: { result: TrackEvent["result"] }) {
  if (result === "correct") {
    return <Check aria-hidden="true" className="text-success-text size-4 shrink-0" />;
  }

  return result === "incorrect" ? (
    <X aria-hidden="true" className="text-destructive-text size-4 shrink-0" />
  ) : null;
}

function useEventYear(event: TrackEvent, formatYear: (year: number) => string) {
  const t = useExtracted();
  const year = event.isRevealed ? event.year : event.guess;

  const text = hasShownGuess(event)
    ? t("{year}. Your guess: {guess}", { guess: formatYear(event.guess), year: formatYear(year) })
    : formatYear(year);

  return { text, year };
}

function useEventVerdict(event: TrackEvent) {
  const t = useExtracted();

  if (event.result === "correct") {
    return t({
      description: "[word-status] Indicates that a word was entered or placed correctly.",
      id: "wordPlacementCorrect",
      message: "Correct",
    });
  }

  return event.result === "incorrect" ? t("Incorrect") : undefined;
}

function draggedYear(
  axis: TimelineAxis,
  step: number,
  start: { year: number; y: number },
  y: number,
) {
  const change = (y - start.y) / (axis.height - 2 * axis.inset);
  const by = Math.round((change * yearsBetween(axis.start, axis.end)) / step) * step;
  return moveYear({ axis, by, year: start.year });
}

export function EventCard({
  active,
  axis,
  cardRef,
  disabled,
  event,
  formatYear,
  onMove,
  onPick,
  step,
  top,
}: {
  active: boolean;
  axis: TimelineAxis;
  cardRef: Ref<HTMLDivElement>;
  disabled: boolean;
  event: TrackEvent;
  formatYear: (year: number) => string;
  onMove: (year: number) => void;
  onPick: () => void;
  step: number;
  top: number;
}) {
  const t = useExtracted();
  const value = useEventYear(event, formatYear);
  const verdict = useEventVerdict(event);
  const verdictId = useId();
  const drag = useRef<{ year: number; y: number } | null>(null);
  const isMovable = !disabled && !event.isRevealed;

  function handleKeyDown(keyEvent: React.KeyboardEvent<HTMLDivElement>) {
    const next = isMovable
      ? keyedYear({
          axis,
          key: keyEvent.key,
          step: keyEvent.shiftKey ? 1 : step,
          year: event.guess,
        })
      : null;

    if (next !== null) {
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
      onMove(next);
    }
  }

  function adjust(by: number) {
    const next = moveYear({ axis, by, year: event.guess });

    return (
      <Button
        size="icon-lg"
        variant="ghost"
        aria-label={`${event.label} · ${formatYear(next)}`}
        disabled={next === event.guess}
        tabIndex={-1}
        onClick={() => {
          onPick();
          onMove(next);
        }}
      >
        {by < 0 ? <Minus /> : <Plus />}
      </Button>
    );
  }

  return (
    <div
      data-slot="timeline-event"
      className={cn(
        ACTIVITY_BOX_CLASS,
        "absolute right-0 -translate-y-1/2 select-none motion-safe:transition-[top] motion-safe:duration-300",
        isMovable && "shadow-sm",
        isMovable && active && "border-viz-accent",
        event.result === "incorrect" && cn(ACTIVITY_LINE_CLASS.wrong, "bg-destructive/10"),
        event.result === "correct" && cn(ACTIVITY_LINE_CLASS.right, "bg-success/10"),
      )}
      style={{ left: CARD_LEFT, top }}
    >
      {verdict && (
        <span id={verdictId} hidden>
          {verdict}
        </span>
      )}
      <div
        aria-describedby={verdict ? verdictId : undefined}
        aria-disabled={!isMovable || undefined}
        aria-label={event.label}
        aria-orientation="vertical"
        aria-valuemax={axis.end}
        aria-valuemin={axis.start}
        aria-valuenow={value.year}
        aria-valuetext={value.text}
        className={cn(
          "focus-visible:ring-ring/50 flex min-h-11 items-center gap-2 rounded-xl px-3 py-1.5 outline-none focus-visible:ring-[3px]",
          isMovable && "cursor-grab touch-none active:cursor-grabbing",
        )}
        onFocus={onPick}
        onKeyDown={handleKeyDown}
        // oxlint-disable-next-line zoonk/held-press-control -- The slider captures the live pointer to drag. A replayed click cannot capture it.
        onPointerDown={(pointerEvent) => {
          if (isMovable) {
            drag.current = { y: pointerEvent.clientY, year: event.guess };
            onPick();
            pointerEvent.stopPropagation();
            pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
          }
        }}
        onPointerMove={(pointerEvent) => {
          if (
            isMovable &&
            drag.current &&
            pointerEvent.currentTarget.hasPointerCapture(pointerEvent.pointerId)
          ) {
            onMove(draggedYear(axis, step, drag.current, pointerEvent.clientY));
          }
        }}
        ref={cardRef}
        role="slider"
        tabIndex={disabled && !event.isRevealed ? -1 : 0}
      >
        <div className="flex min-w-0 flex-1 flex-col">
          {!isMovable && (
            <p
              className={cn(
                "text-xs font-semibold tabular-nums",
                event.isRevealed ? "text-foreground" : "text-viz-accent",
              )}
            >
              {formatYear(event.isRevealed ? event.year : event.guess)}
            </p>
          )}
          <p className="text-sm leading-snug font-medium">{event.label}</p>
          {hasShownGuess(event) && (
            <p className="text-muted-foreground text-xs tabular-nums">
              {t("Your guess: {guess}", { guess: formatYear(event.guess) })}
            </p>
          )}
        </div>

        {isMovable ? (
          <GripVertical aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
        ) : (
          <ResultIcon result={event.result} />
        )}
      </div>
      {isMovable && (
        <div className="text-viz-accent flex items-center justify-between gap-1 px-1 text-sm font-semibold tabular-nums">
          {adjust(-1)}
          <span aria-hidden="true">{formatYear(event.guess)}</span>
          {adjust(1)}
        </div>
      )}
    </div>
  );
}
