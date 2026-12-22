"use client";

import { keepTuned } from "@zoonk/player/activities/play/tuned-on-device";
import { useEffect } from "react";

/** A note of the strip the lesson has heard. */
export const HEARD_NOTE = "[data-slot=play-track] [data-state=heard]";

const NOTE_EVERY_MS = 1100;
const NOTE_SECONDS = 1;
const LOUDNESS = 0.35;
const OVERTONES = Array.from({ length: 6 }, (_, index) => index + 1);
/** Each overtone fades this much faster than the one below it, as on a plucked string. */
const FADE = 1.6;

const A4 = { hertz: 440, midi: 69 };
const OCTAVE = 12;

/** A plucked string, written straight into the samples. */
function pluck(context: AudioContext, midi: number): AudioBuffer {
  const hertz = A4.hertz * 2 ** ((midi - A4.midi) / OCTAVE);
  const { sampleRate } = context;
  const buffer = context.createBuffer(1, sampleRate * NOTE_SECONDS, sampleRate);

  const samples = Float32Array.from({ length: buffer.length }, (_, index) => {
    const at = index / sampleRate;

    return OVERTONES.reduce(
      (sum, overtone) =>
        sum +
        (Math.sin(2 * Math.PI * hertz * overtone * at) / overtone) *
          Math.exp(-FADE * overtone * at) *
          LOUDNESS,
      0,
    );
  });

  buffer.copyToChannel(samples, 0);
  return buffer;
}

/**
 * Stands in for the microphone with a tuned guitar that plays `notes`, each until the lesson has
 * heard it, so a picture shows what the product's own listener ticked. It reaches no speaker.
 */
export function useGuitarInTheRoom(notes: readonly number[] | undefined) {
  useEffect(() => {
    if (!notes) {
      return;
    }

    const { mediaDevices } = navigator;
    const openRealMicrophone = mediaDevices.getUserMedia.bind(mediaDevices);
    let timer: ReturnType<typeof setInterval> | undefined;

    keepTuned("guitar");

    mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const room = context.createMediaStreamDestination();

      timer = setInterval(() => {
        const next = notes[document.querySelectorAll(HEARD_NOTE).length];

        if (next !== undefined) {
          const string = new AudioBufferSourceNode(context, { buffer: pluck(context, next) });
          string.connect(room);
          string.start();
        }
      }, NOTE_EVERY_MS);

      await context.resume();
      return room.stream;
    };

    return () => {
      clearInterval(timer);
      mediaDevices.getUserMedia = openRealMicrophone;
    };
  }, [notes]);
}
