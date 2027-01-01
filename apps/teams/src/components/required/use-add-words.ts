import { useExtracted } from "next-intl";
import { type PartRow } from "./part-words";

export function isPerson({ id }: Pick<PartRow, "id">): boolean {
  return id === "answerer" || id === "otherAnswerer";
}

/** What the button says that opens a question only the company can answer. */
export function useAddWords(): (row: Pick<PartRow, "id">) => string {
  const t = useExtracted();

  return (row) =>
    isPerson(row)
      ? t({
          description: "A button. Picks the person who answers questions about a course.",
          message: "Pick somebody",
        })
      : t({
          description:
            "A button. Opens the field for what a company has to say of its own, such as its policy.",
          message: "Add it",
        });
}
