import { type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { type DrawingShape } from "@zoonk/core/library/drawings/drawing-contract";
import {
  type DrawnExplanation,
  drawnExplanationSchema,
} from "@zoonk/core/library/drawings/drawn-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";

export type TextShape = Extract<DrawingShape, { kind: "text" }>;

/** Where a drawing stands. `hasPlayed`: as it is once its film has run. */
type Seen = { hasPlayed?: boolean; place: number };

const HAS_LETTERS = /\p{L}/u;

/** What can be said in other words there. A number alone stands where it does for a reason. */
export function listPictureWords(
  drawing: LessonDrawing,
  { hasPlayed = false, place }: Seen,
): TextShape[] {
  const at = drawing.places[place];
  const picture = (hasPlayed ? at?.film.at(-1)?.picture : undefined) ?? at?.picture ?? 0;

  return (drawing.pictures[picture]?.shapes ?? []).flatMap((index) => {
    const shape = drawing.shapes[index];
    return shape?.kind === "text" && HAS_LETTERS.test(shape.text) ? [shape] : [];
  });
}

export function readDrawn(content: LessonScreen["content"]): DrawnExplanation | null {
  const drawn = drawnExplanationSchema.safeParse(content.drawn);
  return drawn.success ? drawn.data : null;
}

/** The pictures somebody changes words on, in the order the screen shows them. */
export function listPictures(drawn: DrawnExplanation | null): Seen[] {
  if (!drawn) {
    return [];
  }

  switch (drawn.kind) {
    case "still":
      return [{ place: drawn.place }];
    case "try":
      return [{ place: drawn.start }];
    case "watch":
      return [{ place: drawn.start }, { hasPlayed: true, place: drawn.place }];
    case "tool":
    case "uses":
      return [];
    default:
      return drawn satisfies never;
  }
}
