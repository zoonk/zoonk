import { useExtracted } from "next-intl";
import { type PartRow } from "./part-words";

/** On the way to giving a course, where nothing around the question says what it's for, or whether it can wait. */
export function useWhyAsked(): (row: Pick<PartRow, "canWait" | "id">) => string {
  const t = useExtracted();

  return ({ canWait, id }) => {
    if (!canWait) {
      return t({
        description:
          "On a sheet that asks a company for its own policy or plan, before it can give a law's course.",
        message: "People read it in the course. The law wants it there from the start.",
      });
    }

    return id === "policy"
      ? t({
          description:
            "On a sheet that asks a company for its own policy, which can be left for another day.",
          message:
            "People read and sign it in the course. You can add it later. Whoever finishes before that won’t have signed it.",
        })
      : t({
          description:
            "On a sheet that asks a company for something of its own, such as its manual, which can be left for another day.",
          message: "People read it in the course. You can add it later.",
        });
  };
}
