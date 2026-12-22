import { type PlayScorePart } from "@zoonk/core/library/instruments/play-score-contract";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { partSequence, stepBeats } from "./play-sequence";

/** The learner sees where the hands go before the count starts. */
const READY_MS = 1500;
const MIN_COUNT = 3;
const LATE_SHARE = 3;
/** A chord is judged this long after it's strummed, so its step can't give way sooner. */
const CHORD_VERDICT_MS = 650;

export type PlayTimeline = {
  beatMs: number;
  /** When each click of the count-in falls. */
  clicks: number[];
  endsAt: number;
  /** The step it starts on: later than the first when Play along takes over midway. */
  from: number;
  /** When a sound starts counting for each step, a little before its own time. */
  opens: number[];
  /** When each step is shown large: ahead of its time, so the hands can get there. */
  shows: number[];
  starts: number[];
};

/** A bar of clicks, or two short ones, and then what comes before a tune that starts mid-bar. */
function countBeats({ beatsPerBar, pickup = 0 }: PlayScorePart, from: number): number {
  const bar = beatsPerBar < MIN_COUNT ? beatsPerBar * 2 : beatsPerBar;
  return bar + (from === 0 && pickup > 0 ? beatsPerBar - pickup : 0);
}

/** Every moment of a part that keeps time, on the clock `now` is read from. */
export function createTimeline({
  earlyMs,
  from,
  now,
  part,
}: {
  earlyMs: number;
  from: number;
  now: number;
  part: PlayScorePart;
}): PlayTimeline {
  const steps = partSequence(part);
  const beats = stepBeats(steps);
  const beatMs = MS_PER_MINUTE / part.tempo;
  const count = Math.ceil(countBeats(part, from));
  const lead = countBeats(part, from) * beatMs;
  const firstAt = now + READY_MS + lead;
  const starts = beats.map((beat) => firstAt + (beat - (beats[from] ?? 0)) * beatMs);

  const beforeMs = (index: number) =>
    index === from ? Infinity : (steps[index - 1]?.beats ?? 0) * beatMs;

  function earlyOf(index: number): number {
    return steps[index - 1]?.kind === "chord"
      ? Math.max(0, Math.min(earlyMs, beforeMs(index) - CHORD_VERDICT_MS))
      : Math.min(earlyMs, beforeMs(index) / LATE_SHARE);
  }

  return {
    beatMs,
    clicks: Array.from({ length: count }, (_, click) => firstAt - lead + click * beatMs),
    endsAt: starts.at(-1) ?? firstAt,
    from,
    opens: steps.map((_, index) => (starts[index] ?? 0) - earlyOf(index)),
    shows: steps.map((_, index) => (starts[index] ?? 0) - Math.min(beatMs, beforeMs(index) / 2)),
    starts: starts.slice(0, -1),
  };
}

/** The step whose moment has come, by one of the timeline's lists of times. */
export function stepAt({
  from,
  now,
  times,
}: {
  from: number;
  now: number;
  times: readonly number[];
}): number {
  return Math.max(
    from,
    times.findLastIndex((time) => time <= now),
  );
}
