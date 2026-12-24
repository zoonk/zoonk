import { useExtracted } from "next-intl";

/** How many things a course's files say, or its law asks, that it may not. */
export function OpenPointsWords({ count, files }: { count: number; files: number }) {
  const t = useExtracted();

  if (files === 0) {
    return t({
      description:
        "What a law asks that a company's own copy of our course may not teach anymore, since somebody changed a lesson.",
      message:
        "{count, plural, one {# thing the law asks may be missing} other {# things the law asks may be missing}}",
      values: { count },
    });
  }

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
