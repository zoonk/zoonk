import { type ListenTarget, type Listener, type ListenerEvent } from "../listener";
import plan from "./speaker-plan.json";

export type SpeakerItem = {
  /** Seconds after the starting sound begins. */
  at: number;
  beats?: number[];
  group: string;
  sound: string;
  target: ListenTarget;
  /** `nothing`: no instrument plays, so any answer is a false alarm. */
  truth: string;
};

export type SpeakerAnswer = {
  answers: Exclude<ListenerEvent, { kind: "start" }>[];
  isExpected: boolean;
  item: SpeakerItem;
  starts: number[];
};

const EARLY_SECONDS = 0.3;
const BEAT_WITHIN_SECONDS = 0.05;

function toTarget(target: (typeof plan.items)[number]["target"]): ListenTarget {
  if (target.pitchClasses) {
    return { kind: "chord", pitchClasses: target.pitchClasses };
  }

  return target.midi === undefined ? { kind: "rhythm" } : { kind: "note", midi: target.midi };
}

export const SPEAKER_ITEMS: readonly SpeakerItem[] = plan.items.map((item) => ({
  ...item,
  target: toTarget(item.target),
}));

export const SPEAKER_TIMES = { slot: plan.slotSeconds, start: plan.startSeconds };

function isRight(event: ListenerEvent): boolean {
  return event.kind === "chord" ? event.isRight : event.kind === "note" && event.match === "right";
}

function keepsBeat(starts: readonly number[], beats: readonly number[]): boolean {
  const [first = 0] = starts;

  return (
    starts.length === beats.length &&
    beats.every((beat, index) => {
      const start = starts[index] ?? 0;
      return Math.abs(start - first - beat) <= BEAT_WITHIN_SECONDS;
    })
  );
}

function answerFor(item: SpeakerItem, events: readonly ListenerEvent[]): SpeakerAnswer {
  const answers = events.filter((event) => event.kind !== "start");
  const starts = events.filter((event) => event.kind === "start").map((event) => event.at);
  const heardRight = answers.some((event) => isRight(event));

  const expected: Record<string, boolean> = {
    nothing: answers.length === 0,
    right: item.beats ? keepsBeat(starts, item.beats) : heardRight,
    wrong: !heardRight,
  };

  return { answers, isExpected: expected[item.truth] ?? false, item, starts };
}

function indexAt(seconds: number, started: number): number {
  const next = SPEAKER_ITEMS.findIndex((item) => started + item.at - EARLY_SECONDS > seconds);
  const last = SPEAKER_ITEMS.at(-1);
  const isOver = seconds > started + (last?.at ?? 0) + plan.slotSeconds - EARLY_SECONDS;

  if (next === -1) {
    return isOver ? SPEAKER_ITEMS.length : SPEAKER_ITEMS.length - 1;
  }

  return next - 1;
}

/**
 * Follows the laptop's list by the microphone's own clock: the starting sound sets zero, and each
 * sound then has its place, so the two pages need no connection.
 */
export function createSpeakerRun(listener: Listener) {
  const answers: SpeakerAnswer[] = [];
  let current = -1;
  let events: ListenerEvent[] = [];
  let zero: number | null = null;

  listener.setTarget({ kind: "note", midi: plan.markerMidi });

  function moveTo(index: number) {
    const finished = SPEAKER_ITEMS[current];

    if (finished) {
      answers.push(answerFor(finished, events));
    }

    events = [];
    current = index;
    listener.setTarget(SPEAKER_ITEMS[index]?.target ?? null);
  }

  return {
    /** Call after each push to the listener, with what it answered. */
    follow(heard: readonly ListenerEvent[], seconds: number) {
      const marker = heard.find((event) => event.kind === "note" && isRight(event));

      if (zero === null) {
        zero = marker?.at ?? null;
        return { answers, index: current, isOver: false, isStarted: zero !== null };
      }

      events.push(...heard);
      const index = indexAt(seconds, zero);

      if (index > current) {
        moveTo(index);
      }

      return { answers, index: current, isOver: index >= SPEAKER_ITEMS.length, isStarted: true };
    },
  };
}
