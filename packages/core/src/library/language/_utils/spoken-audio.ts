import "server-only";
import {
  MAX_SPOKEN_ANSWER_DURATION_MS,
  MAX_SPOKEN_AUDIO_BYTES,
  isSpokenAudioMediaType,
} from "../spoken-answer-contract";
import { readPlayedMs } from "./played-length";

export type SpokenAudio = { bytes: Uint8Array; mediaType: string };

export async function isValidSpokenAudio(audio: SpokenAudio): Promise<boolean> {
  if (
    audio.bytes.byteLength === 0 ||
    audio.bytes.byteLength > MAX_SPOKEN_AUDIO_BYTES ||
    !isSpokenAudioMediaType(audio.mediaType)
  ) {
    return false;
  }

  const playedMs = await readPlayedMs(audio.bytes);
  return playedMs !== null && playedMs <= MAX_SPOKEN_ANSWER_DURATION_MS;
}
