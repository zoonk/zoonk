import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import { useExtracted } from "next-intl";

/** Under a row: who they meet, or who says it's done. */
export function useWhoWords(): (item: Pick<ShownMonthItem, "kind" | "who">) => string | null {
  const t = useExtracted();

  return function toWords({ kind, who }) {
    if (!who) {
      return null;
    }

    const { as, name } = who;

    if (kind === "do") {
      return t({
        description: "Under something to do at work: who looks at it and says it's done.",
        message: "{name} checks",
        values: { name },
      });
    }

    if (kind === "say") {
      return t({
        description:
          "Under a question about a new person, such as “Ready for calls?”: who answers it.",
        message: "{name} says",
        values: { name },
      });
    }

    return as === "buddy"
      ? t({
          description:
            "Under a meeting with whoever helps a new person settle in. {name} is that person.",
          message: "{name}, your buddy",
          values: { name },
        })
      : name;
  };
}
