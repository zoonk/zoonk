import { useWorkQuestion, useWorkWords } from "@/components/company/work-words";
import { WORK_STICKERS } from "@/components/required/work-stickers";
import { type AllLaws, FINDER_PLACES, FINDER_REGIONS, type FinderPlace } from "@/lib/law-finder";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Flag } from "@zoonk/ui/components/language-flag";
import { ChevronDownIcon, MapPinIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLawPlaceName, usePlaceNames } from "../law-words";
import { MORE_KINDS, PLACE_NAME } from "./finder-css";

const FLAGS = { BR: "br", EU: "eu", GB: "gb", US: "us" } as const;

const WORK_PICTURE_SIZE = 56;

/** The small file, which a phone draws a hair larger than it is, so twenty of them stay light. */
const WORK_PICTURE_FILE = "48px";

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

function WorkTile({ work: { activity, codes, firstIn } }: { work: AllLaws["work"][number] }) {
  const words = useWorkWords();

  return (
    <label
      className="st-card teams-finder-tile"
      data-first={firstIn.join(" ")}
      data-in={codes.join(" ")}
    >
      <input className="sr-only" type="checkbox" value={activity} />
      <LessonPicture
        loading="lazy"
        picture={getSticker(WORK_STICKERS[activity])}
        size={WORK_PICTURE_SIZE}
        sizes={WORK_PICTURE_FILE}
      />
      <span>{words[activity]}</span>
    </label>
  );
}

/** A control of the page's own, so it works before any script. */
function MoreKinds() {
  const t = useExtracted();

  return (
    <label className="st-card teams-finder-tile teams-finder-more">
      <input className="sr-only" type="checkbox" value={MORE_KINDS} />
      <PlusIcon aria-hidden="true" />
      <span>
        {t({
          description: "A button after a few kinds of work, such as shops: shows the others.",
          message: "More kinds",
        })}
      </span>
    </label>
  );
}

const WORK_TITLE_ID = "work-title";

/** Where they are, then what their people do there, each a picture to press. */
export function FinderPicks({
  member,
  place: firstPlace,
  work,
}: {
  /** The country of the union picked before anybody does. */
  member: string;
  place: FinderPlace;
  work: AllLaws["work"];
}) {
  const t = useExtracted();
  const names = usePlaceNames();
  const question = useWorkQuestion();

  return (
    <>
      <div
        aria-label={t({
          description: "Read aloud: over the places a law can be seen for.",
          message: "Where",
        })}
        className="teams-finder-places"
        role="group"
      >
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
          <RegionSelect first={place === "EU" ? member : ""} key={place} place={place} />
        ))}
      </div>
      <div aria-labelledby={WORK_TITLE_ID} className="teams-finder-work" role="group">
        <p id={WORK_TITLE_ID}>{question}</p>
        <div>
          {work.map((one) => (
            <WorkTile key={one.activity} work={one} />
          ))}
          <MoreKinds />
        </div>
      </div>
    </>
  );
}
