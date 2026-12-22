import { type InputLevel } from "../level-meter";
import { type ListenerEvent, createListener } from "../listener";
import { type Microphone, openMicrophone } from "../microphone";
import { toWav } from "./wav";

const FULL_SCALE = 32_767;

export type Heard = {
  events: readonly ListenerEvent[];
  level: InputLevel;
  midi: number | null;
  /** Of microphone input since it opened. */
  seconds: number;
};

export type ListeningSession = Awaited<ReturnType<typeof openListening>>;

function toInt16(samples: Float32Array): Int16Array {
  return Int16Array.from(samples, (sample) =>
    Math.round(Math.max(-1, Math.min(1, sample)) * FULL_SCALE),
  );
}

/** The phone's screen stays on, since a locked phone closes the microphone. */
async function keepScreenOn(): Promise<WakeLockSentinel | null> {
  try {
    return await navigator.wakeLock.request("screen");
  } catch {
    return null;
  }
}

/** The microphone and the listener for one test, with everything it heard kept on the device. */
export async function openListening({ onEnded }: { onEnded: () => void }) {
  const chunks: Int16Array[] = [];
  const watchers = new Set<(heard: Heard) => void>();
  const early: Float32Array[] = [];
  let listener: ReturnType<typeof createListener> | null = null;

  const hear = (samples: Float32Array) => {
    if (!listener) {
      early.push(samples);
      return;
    }

    chunks.push(toInt16(samples));
    const events = listener.push(samples);
    const heard = { ...listener.reading(), events };
    watchers.forEach((watcher) => watcher(heard));
  };

  const microphone: Microphone = await openMicrophone({ onEnded, onSamples: hear });
  const { sampleRate } = microphone.context;
  const ready = createListener({ sampleRate });
  listener = ready;
  early.forEach((samples) => hear(samples));
  const screen = await keepScreenOn();

  return {
    context: microphone.context,
    listener: ready,
    microphone: microphone.label,
    recording: () => toWav({ chunks, sampleRate }),
    sampleRate,
    stop: () => {
      microphone.stop();
      void screen?.release();
    },
    watch: (watcher: (heard: Heard) => void) => {
      watchers.add(watcher);

      return () => {
        watchers.delete(watcher);
      };
    },
  };
}
