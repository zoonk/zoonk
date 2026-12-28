"use client";

import {
  timelineTargets,
  yearIndex,
  yearStep,
} from "@zoonk/core/library/activities/templates/_utils/timeline";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ToolHand } from "../_components/tool-hand";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { useCanvasQuestion } from "../_utils/canvas-question";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { type TrackEvent, hasShownGuess } from "./timeline-event-card";
import { TimelineGaps } from "./timeline-gaps";
import { snapYear } from "./timeline-scale";
import { TimelineTrack } from "./timeline-track";
import { useFormatYear } from "./use-format-year";
import { useTimelineAxis, yearToY } from "./use-timeline-axis";

const placedSchema = z.int().nonnegative();
const guessSchema = z.int().nullable();

/** How far from its date an event may be put, as a part of the whole line. */
const CLOSE_SHARE = 0.05;

type TimelineProps = ActivityRendererProps<"timeline">;
type Fields = TimelineProps["content"]["fields"];

const MIN_HEIGHT = 320;
const REM = 16;
const CHARACTER_WIDTH = 7.2;
const CARD_CHROME = 150;
const LINE_HEIGHT = 20;
const CARD_BASE = 74;

/** The room each card needs, which grows with the learner's text size. */
function cardGap(labels: readonly string[], width: number): number {
  const scale =
    typeof document === "undefined"
      ? 1
      : Number(getComputedStyle(document.documentElement).fontSize.replace("px", "")) / REM;

  const longest = Math.max(...labels.map((label) => label.length), 1);
  const room = Math.max(width / scale - CARD_CHROME, CHARACTER_WIDTH);
  const lines = Math.ceil((longest * CHARACTER_WIDTH) / room);
  return (CARD_BASE + LINE_HEIGHT * Math.max(lines, 1)) * scale;
}

function TimelineDescription({
  dated,
  end,
  events,
  formatYear,
  start,
}: {
  dated: readonly { label: string; year: number }[];
  end: number;
  events: readonly TrackEvent[];
  formatYear: (year: number) => string;
  start: number;
}) {
  const t = useExtracted();
  const space = useSentenceSpace();

  function describeEvent(event: TrackEvent) {
    if (!event.isRevealed) {
      return t("{label}: placed at {year}.", { label: event.label, year: formatYear(event.guess) });
    }

    return hasShownGuess(event)
      ? t("{label}: {year}, your guess was {guess}.", {
          guess: formatYear(event.guess),
          label: event.label,
          year: formatYear(event.year),
        })
      : t("{label}: {year}.", { label: event.label, year: formatYear(event.year) });
  }

  const sentences = [
    t("A timeline from {start} to {end}.", { end: formatYear(end), start: formatYear(start) }),
    ...dated.map((item) =>
      t("{label}: {year}.", { label: item.label, year: formatYear(item.year) }),
    ),
    ...events.map((event) => describeEvent(event)),
  ];

  return <ActivityTextAlternative>{sentences.join(space)}</ActivityTextAlternative>;
}

function ExploredTimeline({ content, labelId }: Pick<TimelineProps, "content" | "labelId">) {
  const { fields } = content;
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();
  const formatYear = useFormatYear(fields.start);
  const dated = [...fields.anchors, ...fields.events].toSorted((a, b) => a.year - b.year);

  const gap = cardGap(
    dated.map((item) => item.label),
    width,
  );

  const axis = {
    end: fields.end,
    height: Math.max(MIN_HEIGHT, gap * (dated.length + 1)),
    inset: gap / 2,
    start: fields.start,
  };

  const { trackRef, yearAt } = useTimelineAxis(axis);

  return (
    <ActivityCanvas labelId={labelId}>
      <div ref={ref}>
        <TimelineTrack
          anchors={dated}
          axis={axis}
          cardGap={gap}
          cardRefs={() => null}
          disabled
          events={[]}
          formatYear={formatYear}
          onMove={() => null}
          step={yearStep(fields)}
          trackRef={trackRef}
          yearAt={yearAt}
        />
      </div>

      <TimelineGaps anchors={fields.anchors} events={fields.events} formatYear={formatYear} />

      <TimelineDescription
        dated={dated}
        end={fields.end}
        events={[]}
        formatYear={formatYear}
        start={fields.start}
      />
    </ActivityCanvas>
  );
}

/** Which way to go from a guess that isn't close enough: null when it is. */
function compareGuess({
  fields,
  guess,
  id,
}: {
  fields: Fields;
  guess: number;
  id: string;
}): "earlier" | "later" | null {
  const target = timelineTargets(fields).find((item) => item.id === id);

  if (!target) {
    return null;
  }

  // On a phone a finger can't hit a year, so close is right as long as nothing else comes between.
  const room = (yearIndex(fields.end) - yearIndex(fields.start)) * CLOSE_SHARE;
  const [from, to] = [Math.min(guess, target.year), Math.max(guess, target.year)];
  const others = [...fields.anchors, ...fields.events.filter((event) => event.id !== id)];
  const isBetween = others.some(({ year }) => year > from && year < to);
  const isClose = yearIndex(to) - yearIndex(from) <= room;

  if ((isClose && !isBetween) || (guess >= target.min && guess <= target.max)) {
    return null;
  }

  return guess < target.year ? "later" : "earlier";
}

/** The event to place waits in the middle of the line, and the hand moves it both ways. */
const HAND_WAY = [
  { x: 0, y: -36 },
  { x: 0, y: 36 },
] as const;

/**
 * Events to place on a line, one at a time. One close enough goes to its real date and stays there;
 * another says which way to move.
 */
function TimelineQuestion({ answer, content, labelId, onAnswerChange, phase }: TimelineProps) {
  const t = useExtracted();
  const { check, fields } = content;
  const { soundsEnabled } = useLessonPlayerConfig();
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();
  const formatYear = useFormatYear(fields.start);
  const labels = [...fields.anchors, ...fields.events].map((item) => item.label);
  const gap = cardGap(labels, width);

  const axis = {
    end: fields.end,
    height: Math.max(MIN_HEIGHT, gap * (labels.length + 1)),
    inset: gap / 2,
    start: fields.start,
  };

  const { trackRef, yearAt } = useTimelineAxis(axis);
  const middle = snapYear({ axis, share: 0.5 });
  const [placed, setPlaced] = usePracticeState("placed", placedSchema, 0);
  const [guess, setGuess] = usePracticeState<number | null>("guess", guessSchema, null);
  const [way, setWay] = useState<"earlier" | "later" | null>(null);
  const checkWhenAnswered = useCheckWhenAnswered(answer);
  const done = phase === "answering" ? placed : fields.events.length;
  const active = fields.events[done];
  usePracticeProgress(done, way !== null);
  useCanvasQuestion(active !== undefined);

  function move(year: number) {
    setGuess(year);
    setWay(null);
  }

  function place() {
    if (!active) {
      return;
    }

    const next = compareGuess({ fields, guess: guess ?? middle, id: active.id });

    if (next) {
      setWay(next);
      playSound("miss", { silent: !soundsEnabled });
      return;
    }

    playSound("select", { silent: !soundsEnabled });
    setPlaced(done + 1);
    setGuess(null);
    setWay(null);

    if (done + 1 === fields.events.length && check.kind === "interaction") {
      onAnswerChange({
        kind: "timeline",
        placements: fields.events.map(({ id, year }) => ({ id, year })),
      });

      checkWhenAnswered();
    }
  }

  const trackEvents: TrackEvent[] = fields.events
    .slice(0, done + 1)
    .map((event, index) => ({
      guess: index < done ? event.year : (guess ?? middle),
      id: event.id,
      isRevealed: index < done,
      label: event.label,
      result: index < done ? "correct" : way && "incorrect",
      year: event.year,
    }));

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="relative" ref={ref}>
        <TimelineTrack
          activeId={active?.id}
          anchors={fields.anchors}
          axis={axis}
          cardGap={gap}
          cardRefs={() => null}
          disabled={!active}
          events={trackEvents}
          formatYear={formatYear}
          onMove={(_, year) => move(year)}
          step={yearStep(fields)}
          trackRef={trackRef}
          yearAt={yearAt}
        />
        {active && placed === 0 && guess === null && !way && (
          <ToolHand
            className="right-10"
            style={{ top: yearToY(middle, axis) }}
            through={HAND_WAY}
          />
        )}
      </div>

      {active && (
        <ActivityBarAction onPress={place}>
          {t({
            description: "Drops an event where the learner moved it on a timeline.",
            message: "Put it here",
          })}
        </ActivityBarAction>
      )}

      {active && way && (
        <TryResult
          word={
            way === "later"
              ? t({
                  description: "The learner placed an event too early on a timeline.",
                  message: "It happened later",
                })
              : t({
                  description: "The learner placed an event too late on a timeline.",
                  message: "It happened earlier",
                })
          }
        />
      )}

      <TimelineDescription
        dated={fields.anchors}
        end={fields.end}
        events={trackEvents}
        formatYear={formatYear}
        start={fields.start}
      />
    </ActivityCanvas>
  );
}

export function TimelineActivity(props: TimelineProps) {
  return props.phase === "explore" ? (
    <ExploredTimeline content={props.content} labelId={props.labelId} />
  ) : (
    <TimelineQuestion {...props} />
  );
}
