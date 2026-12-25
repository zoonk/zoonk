import { readFileSync } from "node:fs";
import { taskResult } from "@zoonk/testing/task-result";

function readRecorded(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`../goals/_test-fixtures/${name}.json`, import.meta.url), "utf8"),
  );
}

export function recordedOutput<T>(
  name: "course-outline" | "goal-specificity" | "lesson-draft" | "lesson-spec" | "skill-graph",
): T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Recorded from the task that returns T.
  return readRecorded(`vaccines-${name}`) as T;
}

type StreamedOutline<Chapter> = { chapters: readonly Chapter[] };

export function replayStreamedOutline<Chapter>(outline: StreamedOutline<Chapter>) {
  return async ({
    isEarlyChapter,
    saveEarlyChapter,
  }: {
    isEarlyChapter: (chapter: Chapter) => boolean;
    saveEarlyChapter: (found: {
      before: Chapter[];
      chapter: Chapter;
      provenance: ReturnType<typeof taskResult>["provenance"];
    }) => Promise<unknown>;
  }) => {
    const result = taskResult(outline);
    const index = outline.chapters.findIndex((chapter) => isEarlyChapter(chapter));
    const chapter = outline.chapters[index];

    const early = chapter
      ? await saveEarlyChapter({
          before: outline.chapters.slice(0, index),
          chapter,
          provenance: result.provenance,
        })
      : null;

    return { ...result, early };
  };
}
