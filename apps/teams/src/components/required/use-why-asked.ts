import { useExtracted } from "next-intl";
import { type PartRow } from "./part-words";

/** On the way to giving a course, where nothing around the question says what it's for, or whether it can wait. */
export function useWhyAsked(): (row: Pick<PartRow, "id" | "isWantedFirst" | "without">) => string {
  const t = useExtracted();

  return ({ id, isWantedFirst = false, without }) => {
    if (id === "technicalLead") {
      return t({
        description:
          "On a sheet that asks a company who answers for a safety training, as Brazil's rules want on each certificate.",
        message: "Their name goes on each certificate. The law wants it there from the start.",
      });
    }

    if (isWantedFirst) {
      const wanted = t({
        description:
          "On a sheet that asks a company for its own policy or plan, on the way to giving a law's course.",
        message: "The law wants it before the course.",
      });

      const unsigned =
        id === "policy" &&
        t({
          description:
            "On a sheet that asks a company for its policy, after what its law says of it. It can be left for another day, and people sign it in the course only once it's there.",
          message: "Nobody signs it until it’s here.",
        });

      return [without ?? wanted, unsigned].filter(Boolean).join(" ");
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
