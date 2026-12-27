import { useExtracted } from "next-intl";

/** "2 of 48 classes", the same wherever an office sees how far a test is. */
export function useClassesDone() {
  const t = useExtracted();

  return ({ done, of }: { done: number; of: number }) =>
    t({
      description: "How many classes finished a test, of all that have it.",
      message: "{done, number} of {of, plural, one {# class} other {# classes}}",
      values: { done, of },
    });
}
