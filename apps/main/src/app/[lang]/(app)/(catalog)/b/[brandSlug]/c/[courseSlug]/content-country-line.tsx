import { HeroLine } from "@/components/catalog/catalog-hero";
import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { AudienceName } from "@zoonk/learn/_components/audience-mark";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { BriefcaseIcon, MapPinIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/**
 * Only a course written for people who work in its field, or for another country than its
 * language's own, says so; others say nothing. Two public courses can share a title, and these
 * facts tell them apart.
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

  const facts = [
    forProfessionals && { content: <AudienceName audience="practitioner" />, key: "audience" },
    country &&
      t({
        description:
          "{country} is a country's name. It always follows the colon, so it never needs an article or a case.",
        message: "Content country: {country}",
        values: { country: country.name },
      }),
  ];

  return (
    <HeroLine icon={forProfessionals ? <BriefcaseIcon /> : <MapPinIcon />}>
      <FactSegments facts={facts} />
    </HeroLine>
  );
}
