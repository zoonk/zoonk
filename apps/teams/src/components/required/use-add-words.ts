import { type StickerName } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { type PartRow } from "./part-words";

export function isPerson({ id }: Pick<PartRow, "id">): boolean {
  return id === "answerer" || id === "otherAnswerer";
}

/** Of what the question is about. */
export function getTaskPicture(row: Pick<PartRow, "id">): StickerName {
  return isPerson(row) ? "speech bubble" : "scroll";
}

/** What the button says that opens a question only the company can answer. */
export function useAddWords(): (row: Pick<PartRow, "id">) => string {
  const t = useExtracted();

  return (row) =>
    isPerson(row)
      ? t({
          description: "[button] A button. Picks the person who answers questions about a course.",
          message: "Pick somebody",
        })
      : t({
          description:
            "A button. Opens the field for what a company has to say of its own, such as its policy.",
          message: "Add it",
        });
}
