import {
  type ClipCandidate,
  discardClipCandidates,
  hearCandidateEnding,
  hearCandidateReading,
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

export async function discardClipCandidatesStep(
  candidates: readonly ClipCandidate[],
): Promise<void> {
  "use step";

  await discardClipCandidates({ urls: candidates.map(({ url }) => url) });
}
