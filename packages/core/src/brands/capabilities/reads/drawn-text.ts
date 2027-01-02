import { z } from "zod";
import { listBookWords } from "../../../library/drawings/drawing-words";
import { type DrawnLine } from "../../../library/drawings/drawn-lines";
import { type DrawnDetail } from "../../courses/_utils/drawn-detail";

const lineSchema = z.object({
  at: z.string().meta({ description: "Where it is, as a change of its words names it" }),
  text: z.string(),
});

/** A drawn lesson as an AI reads it: words and where each is, with none of its shapes. */
export const drawnTextSchema = z
  .object({
    map: z.array(lineSchema).meta({ description: "What it says at the end, all it taught" }),
    onPicture: z.array(z.string()).meta({ description: "The words written on its drawing" }),
    screens: z.array(
      z.object({
        drop: z
          .string()
          .optional()
          .meta({ description: "Names this screen when it's to go. Missing: it has to stay" }),
        lines: z.array(lineSchema),
      }),
    ),
  })
  .meta({
    description:
      "For a lesson taught on one drawing: every line it says, screen by screen. null for a lesson made of separate screens",
  });

function toLines(lines: readonly DrawnLine[]) {
  return lines.map(({ at, text }) => ({ at, text }));
}

export function toDrawnText(detail: DrawnDetail | null): z.input<typeof drawnTextSchema> | null {
  return (
    detail && {
      map: toLines(detail.map),
      onPicture: listBookWords(detail.drawing),
      screens: detail.screens.map(({ drop, lines }) => ({ drop, lines: toLines(lines) })),
    }
  );
}
