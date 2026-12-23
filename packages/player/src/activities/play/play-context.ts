import { type PlayMark } from "@zoonk/core/library/instruments/play-contract";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { type Listener, type ListenerEvent } from "../../listening/listener";
import { type PlayHint } from "./play-help";
import { type PlayTimeline } from "./play-timeline";
import { type PlayWork, isPlayedOut } from "./play-work";
import { type TuningView } from "./tuning";

const TARGET_MS = 1200;
/** What the speaker played takes this long to leave the room. */
export const RING_MS = 250;

type PlayStage = "done" | "humming" | "idle" | "paused" | "playing" | "tuning";

export type PlayNote = { inMs: number; lastsMs: number; midis: readonly number[] };

export type PlaySound = {
  click: (inMs: number) => void;
  play: (notes: readonly PlayNote[]) => void;
  stop: () => void;
};

export type PlayEar = Pick<Listener, "pause" | "resume" | "setTarget">;

export type PlaySnapshot = PlayWork & {
  hint: PlayHint | null;
  /** From 0 to 1, how much of a held hum is in. */
  hummed: number;
  /** The app is making the sound, so it isn't listening. */
  isSounding: boolean;
  /** Help turned Play along on for this part only: the next one is listened to again. */
  listensNext: boolean;
  stage: PlayStage;
  /** The step shown large, counting repeats. */
  step: number;
  /** Set while the part keeps time. */
  timeline: PlayTimeline | null;
  tuning: TuningView | null;
};

/** One thing the learner does: tuning, humming, a step that waits or a part that keeps time. */
export type PlayPhase = {
  /** `at` is now, and each event's own `at` is when it started, on the same clock. */
  hear?: (heard: { at: number; events: readonly ListenerEvent[]; midi: number | null }) => void;
  tick: (at: number) => void;
};

export type PlayContext = ReturnType<typeof createPlayContext>;

/** What a set's phases share: what the screen shows, the listener and the speaker. */
export function createPlayContext({
  now,
  score,
  sound,
  work,
}: {
  now: () => number;
  score: PlayScore;
  sound: PlaySound;
  work: PlayWork;
}) {
  const watchers = new Set<() => void>();
  let ear: PlayEar | null = null;
  let soundsUntil = 0;

  let state: PlaySnapshot = {
    ...work,
    hint: null,
    hummed: 0,
    isSounding: false,
    listensNext: false,
    stage: isPlayedOut({ parts: score.parts, work }) ? "done" : "idle",
    step: work.marks[work.part]?.length ?? 0,
    timeline: null,
    tuning: null,
  };

  function set(patch: Partial<PlaySnapshot>) {
    state = { ...state, ...patch };
    watchers.forEach((watcher) => watcher());
  }

  const marks = () => state.marks[state.part] ?? [];

  const part = () => score.parts[state.part];

  function setMarks(next: readonly PlayMark[]) {
    if (next.length !== marks().length || next.some((mark, index) => mark !== marks()[index])) {
      set({ marks: state.marks.with(state.part, [...next]) });
    }
  }

  /** Pauses the listener while the app sounds, so it never hears itself. */
  function soundUntil(until: number) {
    soundsUntil = until;
    ear?.pause();
    set({ isSounding: true });
  }

  /** While the app plays a part for the learner, the ear stays closed between its notes too. */
  function hush() {
    if (state.isAlong) {
      ear?.pause();
    } else {
      ear?.resume();
    }

    set({ isSounding: false });
  }

  return {
    hush,
    limits: score.limits,
    listenFor: (target: Parameters<PlayEar["setTarget"]>[0]) => ear?.setTarget(target),
    marks,
    now,
    part,
    read: () => state,

    /** A part on the beat is played in one go, so one that stopped midway starts over. */
    rewind() {
      setMarks(!state.isAlong && part()?.pace === "beat" ? [] : marks());
      set({ step: marks().length });
    },

    score,
    set,

    setEar(next: PlayEar | null) {
      ear = next;
    },

    setMarks,

    /** Clears what the last phase showed or sounded. */
    settle() {
      sound.stop();
      hush();
      set({ hint: null, hummed: 0, timeline: null, tuning: null });
    },

    /** Plays what the learner is asked for. */
    show(midis: readonly number[]) {
      sound.play([{ inMs: 0, lastsMs: TARGET_MS, midis }]);
      soundUntil(now() + TARGET_MS + RING_MS);
    },

    sound,
    soundUntil,
    soundsUntil: () => soundsUntil,

    subscribe: (watcher: () => void) => {
      watchers.add(watcher);

      return () => {
        watchers.delete(watcher);
      };
    },
  };
}
