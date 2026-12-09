import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import { saveLessonTileWords } from "@zoonk/core/library/language/lesson-tile-words";
import { type SilentRow } from "@zoonk/core/library/language/silent-audio";
import {
  type OwedSentenceOrdersStatus,
  type SentenceOrderCandidates,
  type SentenceOrderCandidatesResult,
  generateSentenceOrderCandidates,
  writeCheckedSentenceOrders,
} from "@zoonk/core/library/language/write-owed-sentence-orders";
import { type ContentAnalytics } from "../../_shared/content-analytics";

type OrdersStepInput = { analytics?: ContentAnalytics; lessonId: string; wait: CallWait };

export async function generateSentenceOrdersStep({
  analytics,
  lessonId,
  wait,
}: OrdersStepInput): Promise<SentenceOrderCandidatesResult> {
  "use step";

  return generateSentenceOrderCandidates({
    analytics,
    lessonId,
    serviceTier: chooseServiceTier({ wait }),
  });
}

export async function writeSentenceOrdersStep({
  analytics,
  candidates,
  lessonId,
  wait,
}: OrdersStepInput & { candidates: SentenceOrderCandidates }): Promise<
  CourseContentWrite<OwedSentenceOrdersStatus>
> {
  "use step";

  return collectCourseContentTags(() =>
    writeCheckedSentenceOrders({
      analytics,
      candidates,
      lessonId,
      serviceTier: chooseServiceTier({ wait }),
    }),
  );
}

export async function saveLessonTileWordsStep({
  lessonId,
}: {
  lessonId: string;
}): Promise<SilentRow[]> {
  "use step";

  return saveLessonTileWords({ lessonId });
}
