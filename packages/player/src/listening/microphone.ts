import { stopTracks } from "@zoonk/learn/speech/use-voice-recorder";

const CHUNK = 1024;

/** Runs on the audio thread, where nothing can be imported, so it goes to the browser as text. */
const CAPTURE_WORKLET = `
registerProcessor("capture", class extends AudioWorkletProcessor {
  chunk = new Float32Array(${CHUNK});
  filled = 0;
  process([input]) {
    for (const sample of input?.[0] ?? []) {
      this.chunk[this.filled++] = sample;
      if (this.filled === ${CHUNK}) {
        this.port.postMessage(this.chunk);
        this.filled = 0;
      }
    }
    return true;
  }
});
`;

/** Voice processing removes held notes as if they were noise, so an instrument needs it all off. */
const INSTRUMENT_AUDIO = {
  autoGainControl: false,
  channelCount: 1,
  echoCancellation: false,
  noiseSuppression: false,
} satisfies MediaTrackConstraints;

export type Microphone = {
  context: AudioContext;
  /** The device's own name for its microphone. */
  label: string;
  stop: () => void;
};

async function connect({
  context,
  onSamples,
  stream,
}: {
  context: AudioContext;
  onSamples: (samples: Float32Array) => void;
  stream: MediaStream;
}) {
  const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: "text/javascript" }));

  try {
    await context.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }

  const capture = new AudioWorkletNode(context, "capture", { numberOfOutputs: 0 });

  capture.port.addEventListener("message", (event: MessageEvent<Float32Array>) =>
    onSamples(event.data),
  );

  capture.port.start();
  context.createMediaStreamSource(stream).connect(capture);
}

/**
 * Opens the microphone as it is, without voice processing. Call it from a tap: Safari only starts
 * audio there. Throws what `getUserMedia` throws when the microphone is refused or missing.
 */
export async function openMicrophone({
  onEnded,
  onSamples,
}: {
  /** The device took the microphone away, such as for a phone call. */
  onEnded: () => void;
  onSamples: (samples: Float32Array) => void;
}): Promise<Microphone> {
  const context = new AudioContext();
  const started = context.resume();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: INSTRUMENT_AUDIO });
    const [track] = stream.getAudioTracks();
    track?.addEventListener("ended", onEnded, { once: true });

    const stop = () => {
      stopTracks(stream);
      void context.close();
    };

    try {
      await started;
      await connect({ context, onSamples, stream });
    } catch (error) {
      stop();
      throw error;
    }

    return { context, label: track?.label ?? "", stop };
  } catch (error) {
    if (context.state !== "closed") {
      void context.close();
    }

    throw error;
  }
}
