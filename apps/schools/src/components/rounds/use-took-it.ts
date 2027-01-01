import { useExtracted } from "next-intl";

/** "2 of 48 classes took it", the same wherever somebody sees how far a test is. It never says which one hasn't. */
export function useTookIt() {
  const t = useExtracted();

  return ({ done, of }: { done: number; of: number }) =>
    t({
      description: "How many classes took a test, of all that have it.",
      message: "{done, number} of {of, plural, one {# class} other {# classes}} took it",
      values: { done, of },
    });
}
