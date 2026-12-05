import { type CallWait } from "@zoonk/ai/provider-options";
import { type OwedSentenceOrdersStatus } from "@zoonk/core/library/language/write-owed-sentence-orders";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { claimRunToken, joinRun } from "../_shared/run-token";
import { voiceWordStep } from "../follow-ups/steps/background-task-steps";
import {
  generateSentenceOrdersStep,
  saveLessonTileWordsStep,
  writeSentenceOrdersStep,
} from "./steps/sentence-orders-steps";

type SentenceOrdersInput = { analytics?: ContentAnalytics; lessonId: string; wait: CallWait };

type TileClip = Parameters<typeof voiceWordStep>[0];

export function getSentenceOrdersToken(lessonId: string): string {
  return `sentence-orders:${lessonId}`;
}

/** Lessons share their tiles' words, so a word another run is voicing is waited for, not paid twice. */
async function voiceTile(clip: TileClip): Promise<void> {
  const { conflict } = await claimRunToken(`voice-word:${clip.wordId}`);

  if (conflict) {
    await joinRun(conflict);
    return;
  }

  await voiceWordStep(clip);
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

  const tiles = await saveLessonTileWordsStep({ lessonId });

  if (tiles) {
    const { orgSlug, targetLanguage, wordIds } = tiles;

    await Promise.allSettled(
      wordIds.map((wordId) => voiceTile({ orgSlug, targetLanguage, wordId })),
    );
  }

  return writeSentenceOrdersStep({ analytics, candidates: generated.candidates, lessonId, wait });
}
