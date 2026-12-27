import "server-only";
import { wordsWidth } from "@/components/marketing/playables/fit-words";
import { type DrawingShape } from "@zoonk/core/library/drawings/drawing-contract";
import {
  type LessonDrawing,
  lessonDrawingSchema,
} from "@zoonk/core/library/drawings/lesson-drawing";

export const DRAWING_ID = "00000000-0000-4000-a000-0000000000d0";

/** How much wider than the lesson's own words a translation may be before its letters shrink. */
const SPARE = 1.55;
const ANCHOR = { end: 1, middle: 0.5 };

/**
 * A real lesson's drawing in another language. Its texts hold a name, such as `round:2`, and `say`
 * gives the words for it. Words with no room for a longer language are drawn smaller.
 */
export function sayDrawing(
  saved: object,
  say: (name: string, amount: string) => string,
): LessonDrawing {
  const drawing = lessonDrawingSchema.parse({ ...saved, id: DRAWING_ID });

  const shapes = drawing.shapes.map((shape): DrawingShape => {
    if (shape.kind !== "text") {
      return shape;
    }

    const [name = "", amount = ""] = shape.text.split(":");
    const text = say(name, amount);
    const width = shape.width * SPARE;
    const size = shape.size * Math.min(1, width / wordsWidth(text, shape.size));
    const grown = (shape.width - width) * (shape.anchor ? ANCHOR[shape.anchor] : 0);

    return { ...shape, size, text, width, x: shape.x + grown };
  });

  return { ...drawing, shapes };
}

export const NO_MARKS = { afterMarks: [], marks: [] };
