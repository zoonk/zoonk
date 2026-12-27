import { type ContentAnalytics } from "../_shared/content-analytics";
import { storeSharedSpeechClipStep } from "./steps/shared-clip-steps";
import { voiceClip } from "./voice-clip";

/** Voices a text every learner may tap, or a team's own lesson says, and saves it as the clip a lesson finds. */
export async function voiceSharedClip({
  analytics,
  language,
  teamId = null,
  text,
}: {
  analytics?: ContentAnalytics;
  language: string;
  teamId?: string | null;
  text: string;
}): Promise<void> {
  const voiced = await voiceClip({
    ...(analytics ? { analytics } : {}),
    destination: { kind: "speechClip", ownerId: null, teamId },
    language,
    text,
  });

  if (voiced.status === "voiced") {
    await storeSharedSpeechClipStep({ candidate: voiced.candidate, language, teamId, text });
  }
}
