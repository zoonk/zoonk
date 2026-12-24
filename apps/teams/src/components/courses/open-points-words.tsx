import { useExtracted } from "next-intl";

export function OpenPointsWords({ count, isLaw }: { count: number; isLaw: boolean }) {
  const t = useExtracted();

  return isLaw
    ? t({
        description:
          "What a law asks that a company's own copy of our course may not teach anymore, since somebody changed a lesson.",
        message:
          "{count, plural, one {# thing the law asks may be missing} other {# things the law asks may be missing}}",
        values: { count },
      })
    : t({
        description:
          "Rules a company gave for a course, in its files or in its own words, that the finished course doesn't say.",
        message:
          "{count, plural, one {# thing you gave us isn’t in the course} other {# things you gave us aren’t in the course}}",
        values: { count },
      });
}
