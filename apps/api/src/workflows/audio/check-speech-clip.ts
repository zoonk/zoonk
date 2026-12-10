import { type AddedSpeechClip } from "@zoonk/core/audio/check-speech-clip";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { findOwedMediaCheckStep, recordFailedMediaCheckStep } from "../_shared/media-check-steps";
import { claimRunToken } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";
import {
  checkSpeechClipEndingStep,
  keepSpeechClipStep,
  replaceSpeechClipStep,
} from "./steps/speech-clip-check-steps";
import { discardClipCandidatesStep } from "./steps/voice-clip-steps";
import { voiceClip } from "./voice-clip";

/** Each of the other two speech models gets one try, so a clip is voiced at most three times. */
const NEW_VOICINGS = 2;

/** `failed`: the check gave up and its failure was counted, so the daily sweep retries it or stops. */
export type SpeechClipCheckStatus =
  | "failed"
  | "kept"
  | "missing"
  | "passed"
  | "replaced"
  | "skipped";

/**
 * A clip that says more than its text is voiced again by the models that haven't voiced it. A new
 * voicing is shown only once its own check heard it say only its text; otherwise the clip stays.
 * A clip deleted or replaced meanwhile keeps what it has, and the voicing is deleted.
 */
async function voiceAgain({
  analytics,
  assetId,
  clip,
}: {
  analytics?: ContentAnalytics;
  assetId: string;
  clip: AddedSpeechClip;
}): Promise<SpeechClipCheckStatus> {
  const voiced = await voiceClip({
    ...(analytics ? { analytics } : {}),
    destination: { kind: "speechClip", ownerId: clip.ownerId },
    language: clip.language,
    maxVoicings: NEW_VOICINGS,
    skipModels: [clip.model],
    strictEnding: true,
    text: clip.text,
  });

  if (voiced.status === "voiced" && voiced.ending === "clean") {
    const replaced = await replaceSpeechClipStep({
      assetId,
      candidate: voiced.candidate,
      replacing: clip.url,
    });

    return replaced ? "replaced" : "missing";
  }

  if (voiced.status === "voiced") {
    await discardClipCandidatesStep([voiced.candidate.url]);
  }

  await keepSpeechClipStep({ assetId, url: clip.url });
  return "kept";
}

async function checkOwedClip(input: {
  analytics?: ContentAnalytics;
  assetId: string;
}): Promise<SpeechClipCheckStatus> {
  const ending = await checkSpeechClipEndingStep({
    analytics: {
      ...(input.analytics?.distinctId ? { distinctId: input.analytics.distinctId } : {}),
      traceId: getWorkflowMetadata().workflowRunId,
    },
    assetId: input.assetId,
  });

  if (ending.status === "added") {
    return voiceAgain({ ...input, clip: ending.clip });
  }

  return ending.status === "clean" ? "passed" : "missing";
}

/**
 * Every run checking a clip holds its token, since the follow-up and the daily sweep can both start
 * one. A check that runs out of retries counts a failure, so a clip whose check keeps failing stops
 * owing one.
 */
export async function checkSpeechClip(input: {
  analytics?: ContentAnalytics;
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
    if (await recordFailedMediaCheckStep({ ...owed, assetId: input.assetId })) {
      await reportFromWorkflow("Checking a speech clip ran out of tries", { error });
    }

    return "failed";
  }
}
