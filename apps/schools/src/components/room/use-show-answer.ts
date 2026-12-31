import { useExtracted } from "next-intl";

/** The only button that puts an answer on the class's big screen. */
export function useShowAnswer(): string {
  const t = useExtracted();

  return t({
    description: "[button] Puts the right answer on the class's big screen.",
    message: "Show everyone the answer",
  });
}
