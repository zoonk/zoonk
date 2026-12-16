import { voiceClipLikeWorkflow } from "../../../audio/_test-utils/clip-voice";
import { saveSilentAudio } from "../silent-audio";
import {
  type LanguageLessonDraft,
  publishLanguageLessonRows,
  storeLanguageLessonDraft,
} from "../write-language-lesson-content";

/** What the lesson workflow does with a reviewed draft: a word that can't be voiced stays silent. */
export async function publishLanguageDraft({
  draft,
  lessonId,
  workflowRunId,
}: {
  draft: LanguageLessonDraft;
  lessonId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const { rows, silent } = await storeLanguageLessonDraft({ draft, lessonId });

  await Promise.allSettled(
    silent.map(async (row) => {
      const candidate = await voiceClipLikeWorkflow({
        destination: { kind: "library", orgSlug: row.orgSlug },
        language: row.language,
        ...(row.reading ? { reading: row.reading } : {}),
        text: row.text,
      });

      await saveSilentAudio({ candidate, row });
    }),
  );

  return publishLanguageLessonRows({ rows, workflowRunId });
}
