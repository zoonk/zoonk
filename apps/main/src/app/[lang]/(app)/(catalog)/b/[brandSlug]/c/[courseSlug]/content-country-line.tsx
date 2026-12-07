import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { getExtracted } from "next-intl/server";

/** Only a course written for another country than its language's own says so; today's say nothing. */
export async function ContentCountryLine({
  country,
}: {
  country: LibraryOutline["contentCountry"];
}) {
  const t = await getExtracted();

  if (!country) {
    return null;
  }

  return (
    <p className="text-muted-foreground mt-3 text-sm">
      {t({
        description:
          "{country} is a country's name. It always follows the colon, so it never needs an article or a case.",
        message: "Content country: {country}",
        values: { country: country.name },
      })}
    </p>
  );
}
