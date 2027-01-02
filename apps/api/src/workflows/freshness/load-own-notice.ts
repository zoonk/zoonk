import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { keepNoticeSourcesStep } from "../research/steps/keep-notice-sources-step";
import { loadBlueprintNoticeStep } from "./steps/load-blueprint-notice-step";

/** The stored notice and what its last reading read with it, without another job's notice an older one took. */
export async function loadOwnNotice({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}) {
  const notice = await loadBlueprintNoticeStep(examBlueprintId);

  return (
    notice && {
      ...notice,
      sourceIds: await keepNoticeSourcesStep({ analytics, background: true, ...notice }),
    }
  );
}
