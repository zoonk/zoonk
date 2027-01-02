import { FINDER_PLACES, FINDER_REGIONS, type FinderPlace } from "@/lib/law-finder";
import { ChevronDownIcon, MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLawPlaceName } from "../law-words";

function useRegionQuestion(): Record<FinderPlace, string> {
  const t = useExtracted();

  const state = t({
    description: "In a menu that lists a country's states, before one is picked.",
    message: "Which state?",
  });

  return {
    BR: state,
    EU: t({
      description:
        "In a menu that lists the countries of the European Union, before one is picked.",
      message: "Which country?",
    }),
    GB: t({
      description:
        "In a menu that lists England, Scotland, Wales and Northern Ireland, before one is picked.",
      message: "Which part?",
    }),
    US: state,
  };
}

function RegionSelect({
  first,
  place,
}: {
  /** The one picked before anybody does. */
  first: string;
  place: FinderPlace;
}) {
  const nameOf = useLawPlaceName();
  const question = useRegionQuestion()[place];

  const options = FINDER_REGIONS[place]
    .map((region) => ({ code: region.code, name: nameOf(region) }))
    .toSorted((one, other) => one.name.localeCompare(other.name));

  return (
    <div className="st-card teams-finder-region" data-place={place}>
      <MapPinIcon aria-hidden="true" />
      <select aria-label={question} defaultValue={first}>
        <option value="">{question}</option>
        {options.map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
      <ChevronDownIcon aria-hidden="true" />
    </div>
  );
}

/** Over the laws, since those of a state come once it's said which one. One shows at a time, for the country picked. */
export function FinderRegion({
  member,
}: {
  /** The country of the union picked before anybody does. */
  member: string;
}) {
  return FINDER_PLACES.map((place) => (
    <RegionSelect first={place === "EU" ? member : ""} key={place} place={place} />
  ));
}
