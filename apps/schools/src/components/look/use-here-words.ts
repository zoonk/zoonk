import { useExtracted } from "next-intl";

/** "29 of 31 here", and "so far" while some class hasn't said, since those 31 aren't everybody yet. */
export function useHereWords() {
  const t = useExtracted();

  return ({ here, isSoFar, of }: { here: number; isSoFar: boolean; of: number }): string =>
    isSoFar
      ? t({
          description:
            "How many students are at school today, of how many were expected in the classes that took attendance. Others haven't yet.",
          message: "{here, number} of {of, number} here so far",
          values: { here, of },
        })
      : t({
          description: "How many students are at school today, of how many were expected.",
          message: "{here, number} of {of, number} here",
          values: { here, of },
        });
}
