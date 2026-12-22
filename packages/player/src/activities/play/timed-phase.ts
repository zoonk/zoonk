import {
  type PlayScorePart,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";
import { isMatch, targetOf } from "./heard-match";
import { type PlayContext, type PlayPhase, RING_MS } from "./play-context";
import { partSequence, stepMidis } from "./play-sequence";
import { type PlayTimeline, createTimeline, stepAt } from "./play-timeline";
import { type PlayMark } from "./play-work";

/** The microphone opens at least this long before the first note, however fast the count was. */
const OPEN_MS = 60;
/** The last note gets this long to be heard. */
const TAIL_MS = 400;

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
  const contrary = new Set<number>();
  const heard = new Set<number>();
  const started = new Set<number>();
  const openAt = (at: number) => stepAt({ from, now: at, times: timeline.opens });
  let open = from;

  context.listenFor(targetOf(steps[from], transpose));
  context.set({ step: from, timeline });
  timeline.clicks.forEach((click) => context.sound.click(click - since));

  if (isAlong) {
    playAll({ context, steps, timeline });
  } else {
    const lastClick = timeline.clicks.at(-1) ?? since;
    context.soundUntil(Math.min(lastClick + RING_MS, (timeline.starts[from] ?? since) - OPEN_MS));
  }

  /** Something started in its moment and nothing said it was another sound: doubt counts as played. */
  const isHeard = (index: number) =>
    heard.has(index) || (started.has(index) && !contrary.has(index));

  function markOf(index: number): PlayMark {
    if (steps[index]?.kind === "rest") {
      return "rest";
    }

    if (isAlong) {
      return "along";
    }

    return isHeard(index) ? "heard" : "missed";
  }

  /** Up to the last step whose moment is over, or that was already heard. */
  function marksAt(at: number, isOver: boolean): PlayMark[] {
    const current = isAlong ? stepAt({ from, now: at, times: timeline.starts }) : openAt(at);
    const until = isOver || heard.has(current) ? current + 1 : current;
    return steps.slice(from, until).map((_, index) => markOf(from + index));
  }

  return {
    hear({ at, events }) {
      for (const event of events) {
        if (event.kind === "start") {
          started.add(openAt(event.at));
        } else {
          (isMatch(event, limits) ? heard : contrary).add(openAt(at));
        }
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
        context.listenFor(targetOf(steps[open], transpose));
      }

      const step = stepAt({ from, now: at, times: timeline.shows });

      if (step !== context.read().step) {
        context.set({ step });
      }
    },
  };
}
