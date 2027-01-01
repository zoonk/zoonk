import { readWords } from "@/lib/read-words";
import { asksStateFor } from "@zoonk/core/requirements/law-views";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type WordsGap } from "@zoonk/core/teams/languages/words-gap";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Schedule } from "./law-schedule";
import { type PartRow, type Requirement } from "./part-words";

/** Whose faces a card shows. */
export const FACES = 3;

export type Obstacle =
  | {
      faces: readonly Requirement["missing"][number][];
      gap: WordsGap;
      kind: "language";
      reader: WordsGap["readers"][number];
    }
  | { country: string; kind: "state" }
  | { kind: "part"; rows: readonly [PartRow, ...PartRow[]] }
  | { kind: "place"; notForHere: NonNullable<Requirement["notForHere"]> }
  | { kind: "schedule"; schedules: readonly Schedule[] };

/** What the course can't be given without, or its law wants before it. The rest is a row of the company's own part. */
export function isInTheWay({ canWait, isMissing, isWantedFirst }: PartRow): boolean {
  return isMissing && (!canWait || isWantedFirst === true);
}

function findOfLaw(
  card: LawCard,
  { locale, required }: { locale: SupportedLocale; required: Requirement },
): Obstacle | null {
  const { lawSchedule, notForHere, rules } = required;

  // One it added for people of its own in another state is right beside the one for here.
  if (notForHere && !notForHere.right?.trainingId) {
    return { kind: "place", notForHere };
  }

  if (rules && asksStateFor(card, rules.place)) {
    return { country: rules.place.country, kind: "state" };
  }

  return card.schedules && lawSchedule === null
    ? {
        kind: "schedule",
        schedules: card.schedules.map(({ id, words }) => ({ id, words: readWords(words, locale) })),
      }
    : null;
}

/** The first thing that keeps somebody from the training, which only whoever runs it can settle. */
export function findObstacle({
  card,
  locale,
  required,
  rows,
}: {
  card: LawCard | null;
  locale: SupportedLocale;
  required: Requirement;
  rows: readonly PartRow[];
}): Obstacle | null {
  const ofLaw = card && findOfLaw(card, { locale, required });

  if (ofLaw) {
    return ofLaw;
  }

  const [first, ...others] = rows.filter((row) => isInTheWay(row));

  if (first) {
    return { kind: "part", rows: [first, ...others] };
  }

  const gap = required.words;

  const reader = gap && (gap.readers.find(({ state }) => state === "missing") ?? gap.readers[0]);

  // The card shows the first of them, and they can be thousands.
  return gap && reader
    ? {
        faces: required.missing.filter(({ id }) => reader.ids.includes(id)).slice(0, FACES),
        gap: { ...gap, readers: [] },
        kind: "language",
        reader: { ...reader, ids: [] },
      }
    : null;
}
