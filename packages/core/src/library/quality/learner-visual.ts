import { type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";

/** Stored visuals can name a publisher without having been drawn from its table. */
export function toLearnerVisual<T extends LessonVisual | null | undefined>(visual: T): T {
  if (
    !visual ||
    visual.kind === "timeline" ||
    (visual.drawnFrom && visual.source && visual.sourceUrl)
  ) {
    return visual;
  }

  return visual.source === null && !visual.sourceUrl
    ? visual
    : { ...visual, source: null, sourceUrl: null };
}

export function withLearnerVisual<T extends { visual?: LessonVisual | null }>(content: T): T {
  const visual = toLearnerVisual(content.visual);
  return visual === content.visual ? content : { ...content, visual };
}
