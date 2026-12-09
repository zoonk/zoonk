import { type CallWait } from "@zoonk/ai/provider-options";
import { type OwedSentenceOrdersStatus } from "@zoonk/core/library/language/write-owed-sentence-orders";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { deliverCourseContent } from "../_shared/course-content-notification";
import {
  generateSentenceOrdersStep,
  saveLessonTileWordsStep,
  writeSentenceOrdersStep,
} from "./steps/sentence-orders-steps";
import { voiceSilentRows } from "./voice-silent-audio";

type SentenceOrdersInput = { analytics?: ContentAnalytics; lessonId: string; wait: CallWait };

export function getSentenceOrdersToken(lessonId: string): string {
  return `sentence-orders:${lessonId}`;
}

/**
 * Writes a lesson's owed word orders, holding its token through `startOnce`. Its sentences changed
 * or split differently, so it first saves and voices a word for each new tile. The orders save
 * refreshes the lesson after the voicing, so learners hear the new tiles at once.
 */
export async function sentenceOrdersWorkflow({
  analytics,
  lessonId,
  wait,
}: SentenceOrdersInput): Promise<OwedSentenceOrdersStatus> {
  "use workflow";

  const generated = await generateSentenceOrdersStep({ analytics, lessonId, wait });

  if (generated.status !== "generated") {
    return generated.status;
  }

  const silent = await saveLessonTileWordsStep({ lessonId });
  await voiceSilentRows({ ...(analytics ? { analytics } : {}), items: silent });

  return deliverCourseContent(
    writeSentenceOrdersStep({ analytics, candidates: generated.candidates, lessonId, wait }),
  );
}
