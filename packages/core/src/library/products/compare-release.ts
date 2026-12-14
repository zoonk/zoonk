import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { compareReleaseLessons } from "@zoonk/ai/tasks/products/compare-release-lessons";
import { type ReleaseComparisonInput, type ReleaseComparisonResult } from "./release-advance";

/** System work no learner waits on. */
const SERVICE_TIER = chooseServiceTier({ wait: "later" });

function toAnalytics(workflowRunId: string) {
  return { contentScope: "shared" as const, traceId: workflowRunId };
}

/** One model call over the notes `loadReleaseComparisonStep` found. */
export async function compareRelease({
  input,
  workflowRunId,
}: {
  input: ReleaseComparisonInput;
  workflowRunId: string;
}): Promise<ReleaseComparisonResult> {
  const { data, provenance } = await compareReleaseLessons({
    analytics: toAnalytics(workflowRunId),
    from: input.from,
    language: input.language,
    lessons: input.lessons,
    product: input.product,
    releaseNotes: input.page.text,
    serviceTier: SERVICE_TIER,
    to: input.to,
  });

  const changed = new Set(data.changed.map(({ lesson }) => lesson - 1));

  return {
    keptLessonIds: input.lessons.filter((_, index) => !changed.has(index)).map(({ id }) => id),
    page: { contentHash: input.page.contentHash, sourceId: input.page.sourceId },
    provenance,
    release: input.to,
    whatsNew: data.whatsNew,
  };
}
