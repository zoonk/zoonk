import { MS_PER_SECOND } from "@zoonk/utils/date";
import { VOICE_RATE, writePiece } from "../piece-of-voice";

const LOUD = 0.4;
const WAVE_LENGTH = 30;

function toSamples(ms: number): number {
  return (ms * VOICE_RATE) / MS_PER_SECOND;
}

/** A piece as a browser sends it: a hum with quiet around it. */
export function makePiece({
  loudness = LOUD,
  quietAfterMs = 0,
  quietBeforeMs = 0,
  soundMs,
}: {
  loudness?: number;
  quietAfterMs?: number;
  quietBeforeMs?: number;
  soundMs: number;
}): Uint8Array {
  const from = toSamples(quietBeforeMs);
  const to = from + toSamples(soundMs);

  return writePiece(
    Float32Array.from({ length: to + toSamples(quietAfterMs) }, (_, at) =>
      at >= from && at < to ? Math.sin((at * 2 * Math.PI) / WAVE_LENGTH) * loudness : 0,
    ),
  );
}
