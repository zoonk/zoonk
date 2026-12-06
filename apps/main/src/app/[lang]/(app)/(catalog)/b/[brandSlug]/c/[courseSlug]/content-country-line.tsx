import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { getVarietyName } from "@zoonk/utils/language-regions";
import { getExtracted } from "next-intl/server";

/**
 * Only a course written for people who work in its field, or for another country than its
 * language's own, says so; others say nothing. Two public courses can share a title, and these
 * facts tell them apart. The variety is named in the course's language, like the country.
 */
export async function ContentCountryLine({
  country,
  forProfessionals,
}: {
  country: LibraryOutline["contentCountry"];
  forProfessionals: boolean;
}) {
  const t = await getExtracted();

  if (!country && !forProfessionals) {
    return null;
  }

  const parts = [
    forProfessionals &&
      t({
        description:
          "Marks a course written for people who work in its field, such as doctors, beside another course with the same title for everyone.",
        message: "For professionals",
      }),
    country &&
      t({
        description:
          "{country} is a country's name. It always follows the colon, so it never needs an article or a case.",
        message: "Content country: {country}",
        values: { country: country.name },
      }),
    country?.lessonVariety &&
      t({
        description:
          "{variety} is a language with its country, such as “Portuguese (Brazil)”. It always follows the colon, so it never needs an article or a case.",
        message: "Lesson language: {variety}",
        values: {
          variety: getVarietyName({
            ...country.lessonVariety,
            userLanguage: country.lessonVariety.language,
          }),
        },
      }),
  ].filter(Boolean);

  return (
    <p className="text-muted-foreground mt-3 text-sm">
      <FactSegments facts={parts} />
    </p>
  );
}
