import { voiceWordStep } from "../follow-ups/steps/background-task-steps";

export type TileClip = Parameters<typeof voiceWordStep>[0];

export function getVoiceTileToken(wordId: string): string {
  return `voice-word:${wordId}`;
}

/** One run per word, so lessons sharing a tile pay for its clip once and wait only on that clip. */
export async function voiceTileWorkflow(clip: TileClip): Promise<void> {
  "use workflow";

  await voiceWordStep(clip);
}
