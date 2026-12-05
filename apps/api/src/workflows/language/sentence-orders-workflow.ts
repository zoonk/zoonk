import { type CallWait } from "@zoonk/ai/provider-options";
import { type OwedSentenceOrdersStatus } from "@zoonk/core/library/language/write-owed-sentence-orders";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { voiceWordStep } from "../follow-ups/steps/background-task-steps";
import {
  generateSentenceOrdersStep,
  saveLessonTileWordsStep,
  writeSentenceOrdersStep,
} from "./steps/sentence-orders-steps";

type SentenceOrdersInput = { analytics?: ContentAnalytics; lessonId: string; wait: CallWait };

export function getSentenceOrdersToken(lessonId: string): string {
  return `sentence-orders:${lessonId}`;
}

/**
 * Writes a lesson's owed word orders, holding its token through `startOnce`, then voices any of
 * its reading tiles without a clip, since its sentences or how they split changed.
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

  const written = await writeSentenceOrdersStep({
    analytics,
    candidates: generated.candidates,
    lessonId,
    wait,
  });

  if (written !== "written") {
    return written;
  }

  const tiles = await saveLessonTileWordsStep({ lessonId });

  if (tiles) {
    const { orgSlug, targetLanguage, wordIds } = tiles;
    await Promise.all(wordIds.map((wordId) => voiceWordStep({ orgSlug, targetLanguage, wordId })));
  }

  return written;
}
