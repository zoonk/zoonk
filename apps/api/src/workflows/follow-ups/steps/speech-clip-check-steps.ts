import {
  type RevoicedSpeechClip,
  type SpeechClipEnding,
  checkSpeechClipEnding,
  replaceSpeechClip,
  revoiceSpeechClip,
} from "@zoonk/core/audio/check-speech-clip";

export async function checkSpeechClipEndingStep(
  input: Parameters<typeof checkSpeechClipEnding>[0],
): Promise<SpeechClipEnding> {
  "use step";

  return checkSpeechClipEnding(input);
}

export async function revoiceSpeechClipStep(
  input: Parameters<typeof revoiceSpeechClip>[0],
): Promise<RevoicedSpeechClip | null> {
  "use step";

  return revoiceSpeechClip(input);
}

export async function replaceSpeechClipStep(
  input: Parameters<typeof replaceSpeechClip>[0],
): Promise<void> {
  "use step";

  await replaceSpeechClip(input);
}
