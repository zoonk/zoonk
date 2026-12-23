import { type PlayMark } from "@zoonk/core/library/instruments/play-contract";
import {
  type PlayScorePart,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";
import { isMatch, isPitchOf, targetOf } from "./heard-match";
import { type PlayContext, type PlayPhase, RING_MS } from "./play-context";
import { partSequence, stepMidis } from "./play-sequence";
import { type PlayTimeline, createTimeline, stepAt } from "./play-timeline";

/** The microphone opens at least this long before the first note, however fast the count was. */
const OPEN_MS = 60;
/** The last note gets this long to be heard. */
const TAIL_MS = 400;
/** A chord is judged this long after it's strummed, so it's not marked as missed sooner. */
const CHORD_VERDICT_MS = 650;

function playAll({
  context,
  steps,
  timeline,
}: {
  context: PlayContext;
  steps: readonly PlayScoreStep[];
  timeline: PlayTimeline;
}) {
  const at = context.now();

  context.sound.play(
    steps
      .slice(timeline.from)
      .map((step, index) => ({
        inMs: (timeline.starts[timeline.from + index] ?? 0) - at,
        lastsMs: step.beats * timeline.beatMs,
        midis: stepMidis(step, context.read().transpose ?? 0),
      })),
  );
}

/** A part that keeps time: the music goes on, and each step is heard in its own moment or not. */
export function createTimedPhase({
  context,
  onDone,
  part,
}: {
  context: PlayContext;
  onDone: () => void;
  part: PlayScorePart;
}): PlayPhase {
  const { limits } = context;
  const { isAlong, transpose } = context.read();
  const before = context.marks();
  const from = before.length;
  const steps = partSequence(part);
  const since = context.now();
  const timeline = createTimeline({ earlyMs: limits.earlyMs, from, now: since, part });
  const heard = new Set<number>();
  const started = new Set<number>();
  const openAt = (at: number) => stepAt({ from, now: at, times: timeline.opens });
  let open = from;

  /** A rest asks for nothing, so the chord before it can still get its answer. */
  function listenTo(step: PlayScoreStep | undefined) {
    const target = targetOf(step, transpose);

    if (target) {
      context.listenFor(target.kind === "chord" ? { ...target, inTime: true } : target);
    }
  }

  listenTo(steps[from]);
  context.set({ step: from, timeline });
  timeline.clicks.forEach((click) => context.sound.click(click - since));

  if (isAlong) {
    playAll({ context, steps, timeline });
  } else {
    const lastClick = timeline.clicks.at(-1) ?? since;
    context.soundUntil(Math.min(lastClick + RING_MS, (timeline.starts[from] ?? since) - OPEN_MS));
  }

  function markOf(index: number): PlayMark {
    if (steps[index]?.kind === "rest") {
      return "rest";
    }

    if (isAlong) {
      return "along";
    }

    return heard.has(index) ? "heard" : "missed";
  }

  /** When a step can't be heard anymore. */
  function closesAt(index: number): number {
    const next = (isAlong ? timeline.starts : timeline.opens)[index + 1] ?? Infinity;
    return !isAlong && steps[index]?.kind === "chord" ? next + CHORD_VERDICT_MS : next;
  }

  /** Up to the first step that isn't heard and still could be. */
  function marksAt(at: number, isOver: boolean): PlayMark[] {
    const pending = steps.findIndex(
      (_, index) => index >= from && !heard.has(index) && at < closesAt(index),
    );

    return steps
      .slice(from, isOver || pending === -1 ? steps.length : pending)
      .map((_, index) => markOf(from + index));
  }

  return {
    hear({ at, events, midi }) {
      const now = openAt(at);

      for (const event of events) {
        if (event.kind === "start") {
          started.add(openAt(event.at));
        } else if (isMatch(event, limits)) {
          // Its answer can come once the next chord is already due.
          heard.add(event.kind === "chord" ? openAt(event.at) : now);
        }
      }

      // The listener won't name a note struck again while it still rings, so its start and pitch say it.
      if (midi !== null && started.has(now) && isPitchOf({ midi, step: steps[now], transpose })) {
        heard.add(now);
      }
    },

    tick(at) {
      const isOver = at >= timeline.endsAt + (isAlong ? 0 : TAIL_MS);
      context.setMarks([...before, ...marksAt(at, isOver)]);

      if (isOver) {
        onDone();
        return;
      }

      if (openAt(at) !== open) {
        open = openAt(at);
        listenTo(steps[open]);
      }

      const step = stepAt({ from, now: at, times: timeline.shows });

      if (step !== context.read().step) {
        context.set({ step });
      }
    },
  };
}
