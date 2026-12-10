import { type ContentAnalytics } from "../_shared/content-analytics";
import { settle } from "../_shared/workflow-report";
import { checkSpeechClip } from "./check-speech-clip";

export type SpeechClipChecksInput = { analytics?: ContentAnalytics; assetIds: string[] };

type SpeechClipChecksResult = { kept: number; passed: number; replaced: number };

export async function speechClipChecksWorkflow({
  analytics,
  assetIds,
}: SpeechClipChecksInput): Promise<SpeechClipChecksResult> {
  "use workflow";

  const checks = await settle(
    "speechClipChecks",
    assetIds.map((assetId) => checkSpeechClip({ analytics, assetId })),
  );

  const statuses = checks.map((check) => (check.status === "fulfilled" ? check.value : null));

  return {
    kept: statuses.filter((status) => status === "kept").length,
    passed: statuses.filter((status) => status === "passed").length,
    replaced: statuses.filter((status) => status === "replaced").length,
  };
}
