import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce } from "../_shared/run-token";
import {
  getSentenceOrdersToken,
  sentenceOrdersWorkflow,
} from "../language/sentence-orders-workflow";
import { getLessonClipsToken, lessonClipsWorkflow } from "./lesson-clips-workflow";

/** What a published language lesson owes once a learner can open it: its word orders and clips, each by its run. */
export async function startLanguageLessonRuns({
  analytics,
  lessonId,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
}): Promise<string[]> {
  return Promise.all([
    startOnce(
      sentenceOrdersWorkflow,
      [{ analytics, lessonId, wait: "soon" }],
      getSentenceOrdersToken(lessonId),
    ),
    startOnce(lessonClipsWorkflow, [{ analytics, lessonId }], getLessonClipsToken(lessonId)),
  ]);
}
