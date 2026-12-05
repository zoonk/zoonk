import { type CallWait } from "@zoonk/ai/provider-options";
import { type UnvoicedTileWords } from "@zoonk/core/library/language/lesson-tile-words";
import { type OwedSentenceOrdersStatus } from "@zoonk/core/library/language/write-owed-sentence-orders";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce, waitForRun } from "../_shared/run-token";
import {
  generateSentenceOrdersStep,
  saveLessonTileWordsStep,
  writeSentenceOrdersStep,
} from "./steps/sentence-orders-steps";
import { getVoiceTileToken, voiceTileWorkflow } from "./voice-tile-workflow";

type SentenceOrdersInput = { analytics?: ContentAnalytics; lessonId: string; wait: CallWait };

export function getSentenceOrdersToken(lessonId: string): string {
  return `sentence-orders:${lessonId}`;
}

async function voiceTiles({ orgSlug, targetLanguage, wordIds }: UnvoicedTileWords): Promise<void> {
  await Promise.allSettled(
    wordIds.map(async (wordId) => {
      const clip = { orgSlug, targetLanguage, wordId };
      await waitForRun(await startOnce(voiceTileWorkflow, [clip], getVoiceTileToken(wordId)));
    }),
  );
}

/** Whether any of the lesson's reading tiles is still without a clip once each has been voiced. */
async function voiceLessonTiles(lessonId: string): Promise<boolean> {
  const tiles = await saveLessonTileWordsStep({ lessonId });

  if (!tiles || tiles.wordIds.length === 0) {
    return false;
  }

  await voiceTiles(tiles);

  const left = await saveLessonTileWordsStep({ lessonId });
  return (left?.wordIds.length ?? 0) > 0;
}

/**
 * Writes a lesson's owed word orders, holding its token through `startOnce`. Its reading tiles
 * without a clip, since its sentences or how they split changed, are voiced first: writing the
 * orders publishes the lesson's new version, which then carries the clips.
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

  const tilesUnvoiced = await voiceLessonTiles(lessonId);

  return writeSentenceOrdersStep({
    analytics,
    candidates: generated.candidates,
    lessonId,
    tilesUnvoiced,
    wait,
  });
}
