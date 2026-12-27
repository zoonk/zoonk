"use client";

import { holdMicrophone } from "@zoonk/ui/lib/audio-session";
import { takeHeldMicrophone } from "@zoonk/ui/lib/held-microphone";
import { holdReload } from "@zoonk/utils/release";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type MicrophoneProblem,
  getMicrophoneProblem,
  stopTracks,
} from "../../speech/use-voice-recorder";
import { type SpeechSample, sampleSpeech } from "./speech-activity";

/** Called on fail, end and close; an AudioContext closes only once. */
function closeContext(context: AudioContext) {
  if (context.state !== "closed") {
    void context.close().catch(() => null);
  }
}

export type CallAudio = {
  blocked: boolean;
  /** Reports whether the learner is speaking until the audio stops. */
  hear: (onSample: (sample: SpeechSample) => void) => void;
  stop: () => void;
  stream: MediaStream;
};

/**
 * Call it in a tap: Safari on iOS asks for the microphone, and starts the context that hears the
 * learner, only during one. A tap made before the page hydrated already asked, from a control
 * marked `data-held-ask="microphone"`, so this takes what that tap opened.
 */
export async function openCallAudio(): Promise<CallAudio | MicrophoneProblem> {
  const release = holdMicrophone();
  const asked = takeHeldMicrophone();
  const context = asked?.context ?? new AudioContext();
  void context.resume().catch(() => null);

  try {
    const stream = await (asked?.stream ?? navigator.mediaDevices.getUserMedia({ audio: true }));
    const hearing: (() => void)[] = [];

    return {
      blocked: false,
      hear: (onSample) => {
        hearing.push(sampleSpeech({ context, onSample, stream }));
      },
      stop: () => {
        for (const stopHearing of hearing.splice(0)) {
          stopHearing();
        }

        stopTracks(stream);
        release();
        closeContext(context);
      },
      stream,
    };
  } catch (error) {
    release();
    closeContext(context);
    return getMicrophoneProblem(error);
  }
}

/** Silence for a call made by typing, since a call always sends an audio track. */
export function openTypedCallAudio(): CallAudio {
  const context = new AudioContext();
  const silence = context.createConstantSource();
  const destination = context.createMediaStreamDestination();
  silence.offset.value = 0;
  silence.connect(destination);
  silence.start();

  return {
    blocked: true,
    hear: () => {
      // A blocked microphone never counts as speaking.
    },
    stop: () => {
      stopTracks(destination.stream);
      closeContext(context);
    },
    stream: destination.stream,
  };
}

/** The intro's tap opens the audio and hands it to the call, which takes it once. */
export function holdCallAudio(audio: CallAudio) {
  const held: { audio: CallAudio | null } = { audio };

  const take = () => {
    const taken = held.audio;
    held.audio = null;
    return taken;
  };

  return { release: () => take()?.stop(), take };
}

export type TappedCallAudio = ReturnType<typeof holdCallAudio>;

export function useCallMicrophone() {
  const [blocked, setBlocked] = useState(false);
  const stopAudio = useRef<(() => void) | null>(null);
  const screenClosed = useRef(false);

  const keep = useCallback((audio: CallAudio): boolean => {
    if (screenClosed.current) {
      audio.stop();
      return false;
    }

    const release = holdReload();

    stopAudio.current = () => {
      release();
      audio.stop();
    };

    setBlocked(audio.blocked);
    return true;
  }, []);

  const stop = useCallback(() => stopAudio.current?.(), []);

  // React reruns this cleanup and setup without unmounting (Strict Mode, Activity), so setup
  // reopens the screen, or every later call would drop its audio.
  useEffect(() => {
    screenClosed.current = false;

    return () => {
      screenClosed.current = true;
      stopAudio.current?.();
    };
  }, []);

  return { blocked, keep, stop };
}
