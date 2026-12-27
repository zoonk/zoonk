import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { DiagramFlawError } from "./diagram-shapes";
import { type PlacedLabel, placeLabel } from "./picture-labels";

type Size = { height: number; width: number };
export type LabelSize = PlacedLabel["size"];

const MAX_LINES = 3;

/** The text over `count` lines of about the same length. */
function breakOver({ count, words }: { count: number; words: readonly string[] }): string {
  const target = words.join(" ").length / count;
  const lines: string[] = [];

  words.forEach((word) => {
    const line = lines.at(-1);
    const isFull = line !== undefined && line.length + word.length / 2 > target;

    if (line === undefined || (isFull && lines.length < count)) {
      lines.push(word);
    } else {
      lines[lines.length - 1] = `${line} ${word}`;
    }
  });

  return lines.join("\n");
}

/** The text on one line, then on as many as it has words for. */
export function breakText(text: string): string[] {
  const words = text.split(/\s+/u);

  return Array.from({ length: Math.min(words.length, MAX_LINES) }, (_, index) =>
    breakOver({ count: index + 1, words }),
  );
}

/** Each size and number of lines the text may take, the easiest to read first. */
export async function shapeLabel({
  canvas,
  sizes,
  style,
  text,
}: {
  canvas: Size;
  sizes: readonly LabelSize[];
  style: "pill" | "plain";
  text: string;
}): Promise<PlacedLabel[]> {
  const shapes = await Promise.all(
    sizes.flatMap((size) =>
      breakText(text).map((lines) =>
        safeAsync(() =>
          placeLabel({
            canvas,
            label: {
              align: "center",
              color: "dark",
              pointTo: null,
              size,
              style,
              text: lines,
              weight: "bold",
              x: canvas.width / 2,
              y: canvas.height / 2,
            },
          }),
        ),
      ),
    ),
  );

  const unknown = shapes.find(({ error }) => error && !(error instanceof DiagramFlawError));

  if (unknown?.error) {
    throw unknown.error;
  }

  return shapes.flatMap(({ data }) => data ?? []);
}
