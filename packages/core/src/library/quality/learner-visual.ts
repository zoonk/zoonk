import { type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";

/**
 * A drawing says where its numbers come from only when that's known: the official table it was
 * drawn from, or the learner's own file. Stored visuals can name a publisher without either, and a
 * file's name is added only for its owner (`withOwnFileNames`).
 */
export function toLearnerVisual<T extends LessonVisual | null | undefined>(visual: T): T {
  if (!visual || visual.kind === "timeline") {
    return visual;
  }

  const isDrawn = visual.drawnFrom && visual.source && visual.sourceUrl;
  const isPlain = visual.source === null && !visual.sourceUrl && !visual.fileName;

  return isDrawn || isPlain
    ? visual
    : { ...visual, fileName: undefined, source: null, sourceUrl: null };
}

export function withLearnerVisual<T extends { visual?: LessonVisual | null }>(content: T): T {
  const visual = toLearnerVisual(content.visual);
  return visual === content.visual ? content : { ...content, visual };
}
