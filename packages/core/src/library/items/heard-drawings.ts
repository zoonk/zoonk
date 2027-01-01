import { type CheckQuestion } from "../lessons/_utils/screen-question-item";
import { type HeardPicture } from "./item-content";

/** What a question is about is a scene, and each of its answers is one thing. */
type Canvas = "landscape" | "square";

/** The same thing drawn for the same place is drawn once. */
export const toDrawingKey = ({ counted, prompt }: HeardPicture, canvas: Canvas) =>
  JSON.stringify([canvas, prompt, counted ?? null]);

/** Its pictures nobody has drawn yet. */
export function listToDraw({ heard, options }: CheckQuestion) {
  return [
    ...(heard?.picture ? [{ canvas: "landscape" as const, picture: heard.picture }] : []),
    ...options.flatMap(({ picture }) => (picture ? [{ canvas: "square" as const, picture }] : [])),
  ].filter(({ picture }) => picture.assetId === null);
}

/** What came of each drawing. Null for one nobody could draw. */
export type HeardDrawn = { assetId: string | null; key: string };

/** The question with what was drawn for it, or null while a picture of it is missing. */
export function withDrawings(
  question: CheckQuestion,
  drawn: readonly HeardDrawn[],
): CheckQuestion | null {
  const fill = (picture: HeardPicture, canvas: Canvas): HeardPicture => ({
    ...picture,
    assetId:
      picture.assetId ??
      drawn.find(({ key }) => key === toDrawingKey(picture, canvas))?.assetId ??
      null,
  });

  const { heard, options } = question;

  const filled = {
    ...question,
    heard: heard && { ...heard, picture: heard.picture && fill(heard.picture, "landscape") },
    options: options.map((option) => ({
      ...option,
      ...(option.picture && { picture: fill(option.picture, "square") }),
    })),
  };

  return listToDraw(filled).length > 0 ? null : filled;
}
