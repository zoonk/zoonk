import { type ContentAnalytics } from "../_shared/content-analytics";
import { checkSpeechClip } from "./check-speech-clip";

export type SpeechClipChecksInput = { analytics?: ContentAnalytics; assetIds: string[] };

type SpeechClipChecksResult = { kept: number; passed: number; replaced: number };

export async function speechClipChecksWorkflow({
  analytics,
  assetIds,
}: SpeechClipChecksInput): Promise<SpeechClipChecksResult> {
  "use workflow";

  // oxlint-disable-next-line zoonk/no-silent-catch -- checkSpeechClip reports the try that gives up; the daily sweep retries the others.
  const checks = await Promise.allSettled(
    assetIds.map((assetId) => checkSpeechClip({ analytics, assetId })),
  );

  const statuses = checks.map((check) => (check.status === "fulfilled" ? check.value : null));

  return {
    kept: statuses.filter((status) => status === "kept").length,
    passed: statuses.filter((status) => status === "passed").length,
    replaced: statuses.filter((status) => status === "replaced").length,
  };
}
