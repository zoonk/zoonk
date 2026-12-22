import {
  type PlayScore,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";
import { type ListenerEvent } from "../../listening/listener";
import { createHummingPhase } from "./humming-phase";
import { createMicClock } from "./mic-clock";
import { type PlayEar, type PlayPhase, type PlaySound, createPlayContext } from "./play-context";
import { partSequence } from "./play-sequence";
import { type PlayWork } from "./play-work";
import { createRepeatGuard } from "./repeat-guard";
import { createTimedPhase } from "./timed-phase";
import { createTuningPhase } from "./tuning-phase";
import { createWaitingPhase } from "./waiting-phase";

export type PlaySession = ReturnType<typeof createPlaySession>;

/**
 * One hands-free set, from Start to its last note. It holds no clock, microphone or speaker: `tick`
 * tells it time passed and `hear` what the listener read, both on the clock `now` gives.
 */
export function createPlaySession({
  now,
  onTuned,
  score,
  sound,
  work,
}: {
  now: () => number;
  /** The learner is done with the tuner, in tune or not. */
  onTuned?: () => void;
  score: PlayScore;
  sound: PlaySound;
  work: PlayWork;
}) {
  const context = createPlayContext({ now, score, sound, work });
  const { drawing } = score.instrument;
  const strings = "strings" in drawing ? drawing.strings.map((string) => string.midi) : null;
  let clock = createMicClock();
  let isListening = false;
  const repeats = createRepeatGuard();
  let passedInRow = 0;
  let phase: PlayPhase | null = null;

  function stop() {
    phase = null;
    context.settle();
  }

  function deafen() {
    isListening = false;
    context.setEar(null);
  }

  function pause() {
    const isTimed = !context.read().isAlong && context.part()?.pace === "beat";
    const kept = isTimed ? [] : context.marks();
    stop();
    deafen();
    context.setMarks(kept);
    context.set({ stage: "paused", step: kept.length });
  }

  function finishPart() {
    const next = context.read().part + 1;

    if (next < score.parts.length) {
      const { isAlong, listensNext } = context.read();
      passedInRow = 0;
      context.set({ isAlong: isAlong && !listensNext, listensNext: false, part: next, step: 0 });
      goOn();
    } else {
      deafen();
      context.set({ stage: "done" });
    }
  }

  /** Goes to whatever comes after the marks so far. */
  function goOn() {
    stop();
    const part = context.part();
    const step = part && partSequence(part)[context.marks().length];

    if (!step) {
      finishPart();
      return;
    }

    context.set({ stage: "playing" });

    if (context.read().isAlong || part.pace === "beat") {
      phase = createTimedPhase({ context, onDone: goOn, part });
    } else if (step.kind === "rest") {
      context.setMarks([...context.marks(), "rest"]);
      goOn();
    } else {
      phase = createWaitingPhase({
        context,
        notBefore: repeats.notBefore(step),
        onDone: (outcome) => finishStep(step, outcome),
        onPause: pause,
        step,
      });
    }
  }

  function playAlong() {
    deafen();
    context.set({ isAlong: true, listensNext: false });
    goOn();
  }

  function finishStep(step: PlayScoreStep, outcome: "heard" | "helped") {
    repeats.finish({ at: now(), outcome, step });
    passedInRow = outcome === "helped" ? passedInRow + 1 : 0;
    context.setMarks([...context.marks(), outcome]);

    if (passedInRow >= score.limits.help.switchAfterPassed) {
      context.set({ isAlong: true, listensNext: true });
    }

    goOn();
  }

  function finishTuning() {
    onTuned?.();
    goOn();
  }

  function tune() {
    if (strings && isListening) {
      stop();
      phase = createTuningPhase({ context, onPause: pause, onTuned: finishTuning, strings });
    }
  }

  function hum() {
    stop();
    phase = createHummingPhase({ context, onHummed: goOn, onPause: pause });
  }

  return {
    hear({
      events,
      midi,
      seconds,
    }: {
      events: readonly ListenerEvent[];
      midi: number | null;
      seconds: number;
    }) {
      const at = now();
      const placed = clock.place({ events, now: at, seconds });

      if (isListening && !context.read().isSounding && !context.read().isAlong) {
        phase?.hear?.({ at, events: placed, midi });
      }
    },

    pause,
    playAlong,
    read: context.read,
    /** Leaves the tuner for the set, tuned or not. */
    skipTuning: finishTuning,

    /** From the tap that starts it or goes on. With no `ear`, the app plays and the learner joins in. */
    start({ ear, tunes = false }: { ear: PlayEar | null; tunes?: boolean }) {
      context.setEar(ear);
      isListening = ear !== null;
      clock = createMicClock();
      passedInRow = 0;
      const { listened, transpose } = context.read();
      context.set({ isAlong: !isListening, listened: listened || isListening, listensNext: false });

      if (isListening && tunes && strings) {
        tune();
      } else if (isListening && drawing.kind === "height" && transpose === null) {
        hum();
      } else {
        goOn();
      }
    },

    subscribe: context.subscribe,

    tick() {
      const at = now();

      if (context.read().isSounding) {
        if (at < context.soundsUntil()) {
          return;
        }

        context.hush();
      }

      phase?.tick(at);
    },

    tune,
  };
}
