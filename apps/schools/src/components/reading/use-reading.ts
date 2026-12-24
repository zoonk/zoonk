"use client";

import { changeOwnWork, sendPiece } from "@/lib/work/student-work-requests";
import { writePiece } from "@zoonk/core/schools/reading/piece-of-voice";
import { type finishReading, type startReading } from "@zoonk/core/schools/reading/read-aloud";
import { stopTracks } from "@zoonk/learn/speech/use-voice-recorder";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { safeAsync } from "@zoonk/utils/error";
import { holdReload } from "@zoonk/utils/release";
import { useCallback, useEffect, useRef, useState } from "react";
import { type z } from "zod";
import { createVoiceCutter, toVoiceRate } from "./cut-voice";

const TRIES = 4;
const WAIT_MS = 800;
const SAMPLES_WORKLET = "/voice-samples.js";

export type ReadingResult = z.output<typeof finishReading.output>;

/** One beginning of a reading, which everything sent for it names. */
type Attempt = z.output<typeof startReading.output>;

export type ReadingStep =
  | "acquiring"
  | "blocked"
  | "ending"
  | "enough"
  | "failed"
  | "ready"
  | "reading"
  | "signedOut";

type Microphone = { close: () => void; end: () => void; readLevel: () => number };

function canListen(): boolean {
  return (
    typeof AudioWorkletNode !== "undefined" &&
    typeof globalThis.navigator?.mediaDevices?.getUserMedia === "function"
  );
}

export function useCanReadAloud(): boolean {
  return useIsMounted() && canListen();
}

/** Opens the microphone and cuts what it hears. The sound is only ever in this page's memory. */
async function openMicrophone({
  context,
  onPiece,
  stream,
}: {
  context: AudioContext;
  onPiece: (samples: Float32Array) => void;
  stream: MediaStream;
}): Promise<Microphone> {
  await context.audioWorklet.addModule(SAMPLES_WORKLET);
  const source = context.createMediaStreamSource(stream);
  const samples = new AudioWorkletNode(context, "voice-samples", { numberOfOutputs: 0 });
  const cutter = createVoiceCutter(onPiece);

  samples.port.addEventListener("message", ({ data }: MessageEvent<Float32Array>) =>
    cutter.add(toVoiceRate(data, context.sampleRate)),
  );

  samples.port.start();
  source.connect(samples);

  const close = () => {
    source.disconnect();
    stopTracks(stream);
    void context.close().catch(() => null);
  };

  return { close, end: cutter.end, readLevel: cutter.readLevel };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

/** The same piece again after a lost answer counts once, so sending it again is always safe. */
async function sendUntilHeard(piece: Parameters<typeof sendPiece>[0], tries = TRIES) {
  const heard = await sendPiece(piece);

  if (heard || tries <= 1) {
    return heard;
  }

  await wait(WAIT_MS);
  return sendUntilHeard(piece, tries - 1);
}

function toTrouble(answer: { reason?: string; status: string } | null | undefined): ReadingStep {
  if (answer?.status === "signedOut") {
    return "signedOut";
  }

  return answer?.reason === "enoughForToday" ? "enough" : "failed";
}

/** One reading at a time: each piece goes out as it's cut, and the page forgets it once it's sent. */
export function useReading({
  assignmentId,
  onDone,
  words,
}: {
  assignmentId: string;
  onDone: (result: ReadingResult) => void;
  /** How many words the text has. The last one ends the reading. */
  words: number;
}) {
  const [step, setStep] = useState<ReadingStep>("ready");
  const [at, setAt] = useState(0);
  const microphone = useRef<Microphone | null>(null);
  const run = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const release = useCallback(() => {
    microphone.current?.close();
    microphone.current = null;
  }, []);

  useEffect(
    () => () => {
      run.current += 1;
      release();
    },
    [release],
  );

  const isBusy = step === "acquiring" || step === "reading" || step === "ending";

  useEffect(() => (isBusy ? holdReload() : undefined), [isBusy]);

  const stopWith = (next: ReadingStep) => {
    run.current += 1;
    release();
    setStep(next);
  };

  const finish = async (attempt: Attempt) => {
    const current = run.current;
    microphone.current?.end();
    release();
    setStep("ending");
    await queue.current;

    if (run.current !== current) {
      return;
    }

    const finished = await changeOwnWork("finishReading", attempt);

    if (run.current !== current) {
      return;
    }

    if (finished?.status === "ready") {
      onDone(finished.data);
      setStep("ready");
    } else {
      stopWith(toTrouble(finished));
    }
  };

  const attemptRef = useRef<Attempt | null>(null);

  /** The microphone and the work it's for. Null when either couldn't be had, and the screen says which. */
  const prepare = async (current: number) => {
    const { data: stream } = await safeAsync(() =>
      navigator.mediaDevices.getUserMedia({
        audio: { autoGainControl: true, echoCancellation: true, noiseSuppression: true },
      }),
    );

    const started = stream && (await changeOwnWork("startReading", { assignmentId }));

    if (stream && started?.status === "ready" && run.current === current) {
      return { attempt: started.data, stream };
    }

    if (stream) {
      stopTracks(stream);
    }

    if (run.current === current) {
      stopWith(stream ? toTrouble(started) : "blocked");
    }

    return null;
  };

  const start = async () => {
    run.current += 1;
    const current = run.current;
    setStep("acquiring");
    setAt(0);
    queue.current = Promise.resolve();
    // Made inside the press, or a phone gives it nothing to hear.
    // oxlint-disable-next-line zoonk/one-sound-player -- It only listens: nothing is played through it.
    const context = new AudioContext();
    const prepared = await prepare(current);

    if (!prepared) {
      void context.close();
      return;
    }

    const { attempt, stream } = prepared;
    attemptRef.current = attempt;
    let pieces = 0;

    const onPiece = (samples: Float32Array) => {
      const number = pieces;
      const audio = new Blob([writePiece(samples)], { type: "audio/wav" });
      pieces += 1;

      queue.current = queue.current.then(async () => {
        if (run.current !== current) {
          return;
        }

        const heard = await sendUntilHeard({ ...attempt, audio, number });

        if (run.current !== current) {
          return;
        }

        if (heard?.status !== "heard") {
          stopWith("failed");
          return;
        }

        setAt(heard.at);

        if (heard.at >= words && microphone.current) {
          void finish(attempt);
        }
      });
    };

    const { data: opened } = await safeAsync(() => openMicrophone({ context, onPiece, stream }));

    if (!opened || run.current !== current) {
      stopTracks(stream);
      opened?.close();

      if (run.current === current) {
        stopWith("failed");
      }

      return;
    }

    microphone.current = opened;
    setStep("reading");
  };

  const stop = () => {
    if (attemptRef.current && microphone.current) {
      void finish(attemptRef.current);
    }
  };

  const readLevel = useCallback(() => microphone.current?.readLevel() ?? 0, []);

  return { at, readLevel, start, step, stop };
}
