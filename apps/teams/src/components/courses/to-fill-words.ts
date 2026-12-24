import { useExtracted } from "next-intl";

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
