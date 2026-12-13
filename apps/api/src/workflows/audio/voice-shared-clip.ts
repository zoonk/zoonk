import { type ContentAnalytics } from "../_shared/content-analytics";
import { storeSharedSpeechClipStep } from "./steps/shared-clip-steps";
import { voiceClip } from "./voice-clip";

/** Voices a text every learner may tap and saves it as the shared clip a tap finds. */
export async function voiceSharedClip({
  analytics,
  language,
  text,
}: {
  analytics?: ContentAnalytics;
  language: string;
  text: string;
}): Promise<void> {
  const voiced = await voiceClip({
    ...(analytics ? { analytics } : {}),
    destination: { kind: "speechClip", ownerId: null },
    language,
    text,
  });

  if (voiced.status === "voiced") {
    await storeSharedSpeechClipStep({ candidate: voiced.candidate, language, text });
  }
}
