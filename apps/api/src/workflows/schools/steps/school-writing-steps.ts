import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { takeWordsToWatch, watchWords } from "@zoonk/core/schools/ai/watch-words";
import { readOwedWriting, takeWritingToRead } from "@zoonk/core/schools/writing/read-writing";

type Owed = { rowId: string; schoolId: string; tries: number };

/**
 * Ids alone go in and out, since a run's log keeps both: never a word a student wrote. Each step runs with
 * every way to a model closed, and only the student's own gate opens one.
 */
export async function takeSchoolWritingStep(): Promise<{ toRead: Owed[]; toWatch: Owed[] }> {
  "use step";

  const now = new Date();
  const [texts, toWatch] = await Promise.all([takeWritingToRead(now), takeWordsToWatch(now)]);

  return {
    toRead: texts.map(({ rowId, schoolId, tries }) => ({ rowId, schoolId, tries })),
    toWatch,
  };
}

export async function readSchoolWritingStep(owed: Owed): Promise<void> {
  "use step";

  await runWithAiClosed(() => readOwedWriting(owed));
}

export async function watchSchoolWordsStep(owed: Owed): Promise<void> {
  "use step";

  await runWithAiClosed(() => watchWords(owed));
}
