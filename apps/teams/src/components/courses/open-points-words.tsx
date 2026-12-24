import { useExtracted } from "next-intl";

/** How many things a course's files say that it doesn't. */
export function OpenPointsWords({ count, files }: { count: number; files: number }) {
  const t = useExtracted();

  return files === 1
    ? t({
        description: "What a company's one file says that its course doesn't.",
        message:
          "{count, plural, one {# thing in your file isn’t in the course} other {# things in your file aren’t in the course}}",
        values: { count },
      })
    : t({
        description: "What a company's files say that its course doesn't.",
        message:
          "{count, plural, one {# thing in your files isn’t in the course} other {# things in your files aren’t in the course}}",
        values: { count },
      });
}
