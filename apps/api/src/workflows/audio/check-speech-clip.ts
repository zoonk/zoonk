import { type SpeechClipCandidate } from "@zoonk/core/audio/check-speech-clip";
import {
  discardUnshownFileStep,
  findOwedMediaCheckStep,
  recordFailedMediaCheckStep,
} from "../_shared/media-check-steps";
import { claimRunToken } from "../_shared/run-token";
import {
  type SpeechClipAnalytics,
  checkSpeechClipEndingStep,
  keepSpeechClipStep,
  replaceSpeechClipStep,
  voiceSpeechClipAgainStep,
} from "./steps/speech-clip-check-steps";

/** Each of the other two speech models gets one try, so a clip is voiced at most three times. */
const NEW_VOICINGS = 2;

export type SpeechClipCheckStatus = "kept" | "missing" | "passed" | "replaced" | "skipped";

/** A new voicing is shown only once it passes its own check, and deleted otherwise. */
async function showIfClean({
  analytics,
  assetId,
  candidate,
}: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
  candidate: SpeechClipCandidate;
}): Promise<boolean> {
  try {
    const ending = await checkSpeechClipEndingStep({ analytics, assetId, candidate });

    if (ending !== "clean") {
      return false;
    }

    await replaceSpeechClipStep({ assetId, candidate });
    return true;
  } finally {
    await discardUnshownFileStep({ url: candidate.url });
  }
}

/** A clip that says more than its text is voiced again by a model that hasn't voiced it yet. */
async function voiceAgain({
  analytics,
  assetId,
}: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
}): Promise<SpeechClipCheckStatus> {
  const skipModels: string[] = [];

  for (let tries = 0; tries < NEW_VOICINGS; tries += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each voicing is tried only after the last one failed its check.
    const candidate = await voiceSpeechClipAgainStep({ analytics, assetId, skipModels });

    if (!candidate) {
      return "missing";
    }

    // oxlint-disable-next-line no-await-in-loop -- Same: one voicing at a time.
    if (await showIfClean({ analytics, assetId, candidate })) {
      return "replaced";
    }

    skipModels.push(candidate.provenance.model);
  }

  await keepSpeechClipStep(assetId);
  return "kept";
}

async function checkOwedClip(input: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
}): Promise<SpeechClipCheckStatus> {
  const ending = await checkSpeechClipEndingStep(input);

  if (ending === "added") {
    return voiceAgain(input);
  }

  return ending === "clean" ? "passed" : "missing";
}

/**
 * Every run checking a clip holds its token, since the follow-up and the daily sweep can both start
 * one. A check that runs out of retries counts a failure, so a clip whose check keeps failing stops
 * owing one.
 */
export async function checkSpeechClip(input: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
}): Promise<SpeechClipCheckStatus> {
  using claim = await claimRunToken(`speech-clip-check:${input.assetId}`);

  const owed = claim.conflict
    ? null
    : await findOwedMediaCheckStep({ assetId: input.assetId, kind: "audio" });

  if (!owed) {
    return "skipped";
  }

  try {
    return await checkOwedClip(input);
  } catch (error) {
    await recordFailedMediaCheckStep({ ...owed, assetId: input.assetId });
    throw error;
  }
}
