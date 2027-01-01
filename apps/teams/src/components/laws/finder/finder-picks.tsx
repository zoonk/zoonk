import { useWorkQuestion, useWorkWords } from "@/components/company/work-words";
import { WORK_STICKERS } from "@/components/required/work-stickers";
import { type AllLaws, FINDER_PLACES, type FinderPlace } from "@/lib/law-finder";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Flag } from "@zoonk/ui/components/language-flag";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePlaceNames } from "../law-words";
import { MORE_KINDS, PLACE_NAME } from "./finder-css";

const FLAGS = { BR: "br", EU: "eu", GB: "gb", US: "us" } as const;

const WORK_PICTURE_SIZE = 56;

/** The small file, which a phone draws a hair larger than it is, so twenty of them stay light. */
const WORK_PICTURE_FILE = "48px";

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
  place: firstPlace,
  work,
}: {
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
