import "server-only";
import {
  type MarkedPracticeLine,
  markPracticeLine,
} from "@zoonk/ai/tasks/practice/mark-practice-line";
import { playPracticeTrainee } from "@zoonk/ai/tasks/practice/play-practice-trainee";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";

type Held<Input> = Omit<Input, "analytics" | "channel" | "model" | "reasoning" | "useFallback"> & {
  holdId: string;
};

const toAnalytics = (holdId: string) => ({ contentScope: "personal", holdId }) as const;

/** The three calls of a page's own test, one for each step of its workflow. */
export async function speakAsTrainee({
  holdId,
  ...input
}: Held<Parameters<typeof playPracticeTrainee>[0]>): Promise<string> {
  const { data } = await playPracticeTrainee({ ...input, analytics: toAnalytics(holdId) });
  return data.words;
}

export async function markTraineeLine({
  holdId,
  ...input
}: Held<Parameters<typeof markPracticeLine>[0]>): Promise<MarkedPracticeLine> {
  const { data } = await markPracticeLine({ ...input, analytics: toAnalytics(holdId) });
  return data;
}

export async function answerTrainee({
  holdId,
  ...input
}: Held<Parameters<typeof writePracticeLine>[0]>): Promise<string> {
  const { data } = await writePracticeLine({
    ...input,
    analytics: toAnalytics(holdId),
    channel: "chat",
  });

  return data.words;
}
