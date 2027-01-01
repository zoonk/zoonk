import { readWords } from "@/lib/read-words";
import { getLawPicture } from "@zoonk/core/requirements/law-pictures";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type seeLawChange } from "@zoonk/core/teams/required/law-changes";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { DutyButton } from "./duties";
import { listOwn } from "./list-own";
import { TellChange } from "./tell-change";

type SeenChange = z.output<typeof seeLawChange.output>;
type Change = SeenChange["changes"][number];

function OneChange({
  card,
  change: { duties, hearBy, since },
  company,
  seen: { people, textIds },
  tells,
  trainingId,
}: {
  card: LawCard;
  change: Change;
  company: string;
  seen: SeenChange;
  /** Our lessons changed with it, and nobody who took them was told yet. */
  tells: boolean;
  trainingId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const words = card.changes?.find((change) => change.since === since);
  const duty = listOwn(card, duties).find(({ done }) => done === null);

  if (!words) {
    return null;
  }

  const tellBy =
    tells &&
    hearBy &&
    t({
      description:
        "Under what a law changes and from when, over the button that tells everybody who took its course. {day} is the last day the law gives for that, such as February 4.",
      message: "Tell people by {day}",
      values: { day: formatIsoDate({ isoDate: hearBy, locale, role: "sentence", today: hearBy }) },
    });

  return (
    <CoverShelf>
      <CoverFrame
        line={tellBy || readWords(words.means, locale)}
        subject={{ ground: "neutral", kind: "sticker", picture: getSticker(getLawPicture(card)) }}
        title={readWords(words.words, locale)}
      >
        {tells && <TellChange company={company} people={people} trainingId={trainingId} />}
        {!tells && duty && (
          <DutyButton
            ask={duty.ask}
            card={card}
            company={company}
            done={duty.done}
            textIds={textIds}
            trainingId={trainingId}
          />
        )}
      </CoverFrame>
    </CoverShelf>
  );
}

/** What starts, from which day, and the one thing to do about it. What we do, and the texts, are in the law's sheet. */
export function LawChanged({
  card,
  company,
  seen,
  trainingId,
}: {
  card: LawCard;
  company: string;
  seen: SeenChange;
  trainingId: string;
}) {
  return seen.changes.map((change, index) => (
    <OneChange
      card={card}
      change={change}
      company={company}
      key={change.since}
      seen={seen}
      tells={seen.hasNews && index === 0}
      trainingId={trainingId}
    />
  ));
}
