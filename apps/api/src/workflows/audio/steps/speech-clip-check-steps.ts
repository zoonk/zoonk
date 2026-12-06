import {
  type SpeechClipCandidate,
  type SpeechClipEnding,
  checkSpeechClipEnding,
  discardSpeechClipCandidate,
  findOwedSpeechClipCheck,
  keepSpeechClip,
  recordFailedSpeechClipCheck,
  replaceSpeechClip,
  voiceSpeechClipAgain,
} from "@zoonk/core/audio/check-speech-clip";

export type SpeechClipAnalytics = Parameters<typeof checkSpeechClipEnding>[0]["analytics"];

export async function findOwedSpeechClipCheckStep(
  assetId: string,
): Promise<{ checkFailures: number } | null> {
  "use step";

  return findOwedSpeechClipCheck(assetId);
}

export async function checkSpeechClipEndingStep(
  input: Parameters<typeof checkSpeechClipEnding>[0],
): Promise<SpeechClipEnding> {
  "use step";

  return checkSpeechClipEnding(input);
}

export async function voiceSpeechClipAgainStep(
  input: Parameters<typeof voiceSpeechClipAgain>[0],
): Promise<SpeechClipCandidate | null> {
  "use step";

  return voiceSpeechClipAgain(input);
}

export async function replaceSpeechClipStep(
  input: Parameters<typeof replaceSpeechClip>[0],
): Promise<void> {
  "use step";

  await replaceSpeechClip(input);
}

export async function discardSpeechClipCandidateStep(
  input: Parameters<typeof discardSpeechClipCandidate>[0],
): Promise<void> {
  "use step";

  await discardSpeechClipCandidate(input);
}

export async function keepSpeechClipStep(assetId: string): Promise<void> {
  "use step";

  await keepSpeechClip(assetId);
}

export async function recordFailedSpeechClipCheckStep(
  input: Parameters<typeof recordFailedSpeechClipCheck>[0],
): Promise<void> {
  "use step";

  await recordFailedSpeechClipCheck(input);
}
