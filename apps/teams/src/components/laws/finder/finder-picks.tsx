import { useWorkQuestion, useWorkWords } from "@/components/company/work-words";
import {
  FINDER_PLACES,
  type FinderPlace,
  type FoundWork,
  type LawsIn,
  toPlaceCode,
} from "@/lib/law-finder";
import { WORK_PICTURES } from "@zoonk/core/requirements/work-pictures";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Flag } from "@zoonk/ui/components/language-flag";
import { ChevronDownIcon, MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLawPlaceName, usePlaceNames } from "../law-words";
import { PLACE_NAME } from "./finder-css";

const FLAGS = { BR: "br", EU: "eu", GB: "gb", US: "us" } as const;

const WORK_PICTURE_SIZE = 56;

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
  regions,
}: {
  /** The one picked before anybody does. */
  first: string;
  place: FinderPlace;
  regions: LawsIn["regions"];
}) {
  const nameOf = useLawPlaceName();
  const question = useRegionQuestion()[place];

  const options = regions
    .map((region) => ({ code: toPlaceCode(region), name: nameOf(region) }))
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

function WorkTile({ work: { activity, codes } }: { work: FoundWork }) {
  const words = useWorkWords();

  return (
    <label className="st-card teams-finder-tile" data-in={codes?.join(" ")}>
      <input className="sr-only" type="checkbox" value={activity} />
      <LessonPicture
        loading="lazy"
        picture={getSticker(WORK_PICTURES[activity])}
        size={WORK_PICTURE_SIZE}
      />
      <span>{words[activity]}</span>
    </label>
  );
}

/** Where they are, then what their people do there, each a picture to press. */
export function FinderPicks({
  found,
  member,
  place: firstPlace,
}: {
  found: Readonly<Record<FinderPlace, LawsIn>>;
  /** The country of the union picked before anybody does. */
  member: string;
  place: FinderPlace;
}) {
  const t = useExtracted();
  const names = usePlaceNames();
  const question = useWorkQuestion();

  return (
    <>
      <fieldset className="teams-finder-places">
        <legend className="sr-only">
          {t({
            description: "Read aloud: over the places a law can be seen for.",
            message: "Where",
          })}
        </legend>
        {FINDER_PLACES.map((place) => (
          <label className="st-card teams-finder-place" key={place}>
            <input
              className="sr-only"
              defaultChecked={place === firstPlace}
              name={PLACE_NAME}
              type="radio"
              value={place}
            />
            <Flag code={FLAGS[place]} />
            <span>{names[place]}</span>
          </label>
        ))}
        {FINDER_PLACES.map((place) => (
          <RegionSelect
            first={place === "EU" ? member : ""}
            key={place}
            place={place}
            regions={found[place].regions}
          />
        ))}
      </fieldset>
      {FINDER_PLACES.map((place) => (
        <fieldset className="teams-finder-work" data-place={place} key={place}>
          <legend>{question}</legend>
          <div>
            {found[place].work.map((work) => (
              <WorkTile key={work.activity} work={work} />
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}
