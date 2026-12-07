import { checkSpeechClip } from "./check-speech-clip";

export type SpeechClipChecksInput = {
  analytics?: Parameters<typeof checkSpeechClip>[0]["analytics"];
  assetIds: string[];
};

type SpeechClipChecksResult = { kept: number; passed: number; replaced: number };

export async function speechClipChecksWorkflow({
  analytics,
  assetIds,
}: SpeechClipChecksInput): Promise<SpeechClipChecksResult> {
  "use workflow";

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
