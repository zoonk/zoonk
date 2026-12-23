import { type ListenerEvent, createListener } from "../../listening/listener";
import { openMicrophone } from "../../listening/microphone";
import { type PlayEar } from "./play-context";

const FULL_DB = -15;
const QUIET_DB = -60;
/** `LevelTrack` takes a linear level, where this one is full. */
const FULL_LEVEL = 0.15;

export type InstrumentEar = PlayEar & {
  readLevel: () => number;
  readPitch: () => number | null;
  stop: () => void;
};

type Heard = { events: readonly ListenerEvent[]; midi: number | null; seconds: number };

/** The device's microphone with the listener behind it. Throws what the browser throws when it's refused. */
export async function openInstrumentEar({
  onEnded,
  onHeard,
}: {
  /** The device took the microphone away, such as for a phone call. */
  onEnded: () => void;
  onHeard: (heard: Heard) => void;
}): Promise<InstrumentEar> {
  let ready: ReturnType<typeof createListener> | null = null;

  const microphone = await openMicrophone({
    onEnded,
    onSamples: (samples) => {
      if (ready) {
        const events = ready.push(samples);
        const { midi, seconds } = ready.reading();
        onHeard({ events, midi, seconds });
      }
    },
  });

  const listener = createListener({ sampleRate: microphone.context.sampleRate });
  ready = listener;

  return {
    pause: () => listener.pause(),

    readLevel() {
      const { db } = listener.reading().level;
      return (Math.max(0, db - QUIET_DB) / (FULL_DB - QUIET_DB)) ** 2 * FULL_LEVEL;
    },

    readPitch: () => listener.reading().midi,
    resume: () => listener.resume(),
    setTarget: (target) => listener.setTarget(target),
    stop: microphone.stop,
  };
}
