import {
  checkSpeechClipEndingStep,
  replaceSpeechClipStep,
  revoiceSpeechClipStep,
} from "./steps/speech-clip-check-steps";

/**
 * A clip voiced while a learner waited is checked once it's stored. One that says more than its
 * text is voiced again by another model, whose clip is checked before it replaces the stored one.
 */
export async function checkSpeechClip({
  assetId,
  userId,
}: {
  assetId: string;
  userId: string;
}): Promise<void> {
  const analytics = { distinctId: userId };
  const ending = await checkSpeechClipEndingStep({ analytics, assetId });

  if (ending !== "added") {
    return;
  }

  const revoiced = await revoiceSpeechClipStep({ analytics, assetId });

  if (revoiced) {
    await replaceSpeechClipStep({ assetId, revoiced });
  }
}
