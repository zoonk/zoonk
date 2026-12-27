import {
  discardClipCandidates,
  hearCandidateEnding,
  hearCandidateReading,
  hearCandidateSounds,
  isCandidateTranscribed,
  matchCandidateReading,
  planClip,
  voiceClipCandidate,
} from "@zoonk/core/audio/voice-clip";

export async function planClipStep(input: Parameters<typeof planClip>[0]) {
  "use step";

  return planClip(input);
}

export async function voiceClipCandidateStep(input: Parameters<typeof voiceClipCandidate>[0]) {
  "use step";

  return voiceClipCandidate(input);
}

export async function hearCandidateEndingStep(input: Parameters<typeof hearCandidateEnding>[0]) {
  "use step";

  return hearCandidateEnding(input);
}

export async function hearCandidateReadingStep(input: Parameters<typeof hearCandidateReading>[0]) {
  "use step";

  return hearCandidateReading(input);
}

export async function hearCandidateSoundsStep(input: Parameters<typeof hearCandidateSounds>[0]) {
  "use step";

  return hearCandidateSounds(input);
}

export async function isCandidateTranscribedStep(
  input: Parameters<typeof isCandidateTranscribed>[0],
) {
  "use step";

  return isCandidateTranscribed(input);
}

export async function matchCandidateReadingStep(
  input: Parameters<typeof matchCandidateReading>[0],
) {
  "use step";

  return matchCandidateReading(input);
}

export async function discardClipCandidatesStep(urls: readonly string[]): Promise<void> {
  "use step";

  await discardClipCandidates({ urls });
}
