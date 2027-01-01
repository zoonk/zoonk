import { useExtracted } from "next-intl";

/** What the page is called, whether there's anything to ask yet or not. */
export function useAskTitle(): string {
  const t = useExtracted();

  return t({
    description: "On a button. A teacher asks questions to a whole class at once.",
    message: "Ask the class",
  });
}
