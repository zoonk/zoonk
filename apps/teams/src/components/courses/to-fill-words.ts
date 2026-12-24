import { useExtracted } from "next-intl";

/** What a law's course still waits for before it can be given, such as the company's policy and who to tell. */
export function useToFillWords() {
  const t = useExtracted();

  return (count: number): string =>
    t({
      description:
        "Beside a law's course that can't be given yet: how many things only the company can say, such as its policy.",
      message: "{count, plural, one {# thing to fill in} other {# things to fill in}}",
      values: { count },
    });
}
