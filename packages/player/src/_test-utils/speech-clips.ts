/* oxlint-disable no-magic-numbers -- A WAV header is fixed byte offsets and sizes. */
import { type VoiceText } from "@zoonk/learn/speech/speech-player-provider";
import { onTestFinished, vi } from "vitest";

/** How long to wait on a clip the browser really plays: a busy machine can freeze the page over a second. */
export const PLAY_TIMEOUT = 5000;

const SAMPLE_RATE = 8000;
const WAV_HEADER_BYTES = 44;
const SILENCE = 128;
const TONE = 40;
const TONE_PERIOD = 20;

export function wavClip(seconds: number): Blob {
  const samples = Math.round(SAMPLE_RATE * seconds);
  const bytes = new Uint8Array(WAV_HEADER_BYTES + samples);
  const view = new DataView(bytes.buffer);
  const encoder = new TextEncoder();

  bytes.set(encoder.encode("RIFF"), 0);
  view.setUint32(4, bytes.byteLength - 8, true);
  bytes.set(encoder.encode("WAVEfmt "), 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  bytes.set(encoder.encode("data"), 36);
  view.setUint32(40, samples, true);

  bytes.set(
    Array.from({ length: samples }, (_, index) =>
      index % TONE_PERIOD < TONE_PERIOD / 2 ? SILENCE + TONE : SILENCE - TONE,
    ),
    WAV_HEADER_BYTES,
  );

  return new Blob([bytes], { type: "audio/wav" });
}

export function speechClips() {
  return vi.fn<VoiceText>(async () => ({
    status: "ready",
    url: URL.createObjectURL(wavClip(0.15)),
  }));
}

type PlayedClip = { preservesPitch: boolean; rate: number; src: string };

export function recordPlayedClips(): PlayedClip[] {
  const played: PlayedClip[] = [];
  // oxlint-disable-next-line typescript/unbound-method -- It's called with the element as `this`.
  const play = HTMLMediaElement.prototype.play;

  const spy = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function recordPlay(
    this: HTMLMediaElement,
  ) {
    if (!this.src.startsWith("data:")) {
      played.push({ preservesPitch: this.preservesPitch, rate: this.playbackRate, src: this.src });
    }

    return play.call(this);
  });

  onTestFinished(() => spy.mockRestore());
  return played;
}

export function countPlays() {
  const plays = vi.fn();

  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
    this: HTMLMediaElement,
  ) {
    plays();
    setTimeout(() => this.dispatchEvent(new Event("ended")), 0);
    return Promise.resolve();
  });

  return plays;
}
