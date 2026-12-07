import {
  type SpeechClipEnding,
  checkSpeechClipEnding,
  keepSpeechClip,
  replaceSpeechClip,
} from "@zoonk/core/audio/check-speech-clip";

export async function checkSpeechClipEndingStep(
  input: Parameters<typeof checkSpeechClipEnding>[0],
): Promise<SpeechClipEnding> {
  "use step";

  return checkSpeechClipEnding(input);
}

export async function replaceSpeechClipStep(
  input: Parameters<typeof replaceSpeechClip>[0],
): Promise<boolean> {
  "use step";

  return replaceSpeechClip(input);
}

export async function keepSpeechClipStep(
  input: Parameters<typeof keepSpeechClip>[0],
): Promise<void> {
  "use step";

  await keepSpeechClip(input);
}
