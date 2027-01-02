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
  | { kind: "failed"; lessons: NonNullable<Requirement["ours"]>["lessons"] }
  | {
      faces: readonly Requirement["missing"][number][];
      gap: WordsGap;
      kind: "language";
      reader: WordsGap["readers"][number];
    }
  | {
      faces: readonly Requirement["missing"][number][];
      kind: "failedLanguage";
      reader: NonNullable<Requirement["withoutTheirs"]>;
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
  const failed =
    (required.isGiven && required.ours?.lessons.filter(({ hasFailed }) => hasFailed)) || [];

  if (failed.length > 0) {
    return { kind: "failed", lessons: failed };
  }

  const ofLaw = card && findOfLaw(card, { locale, required });

  if (ofLaw) {
    return ofLaw;
  }

  const [first, ...others] = rows.filter((row) => isInTheWay(row));

  if (first) {
    return { kind: "part", rows: [first, ...others] };
  }

  const { withoutTheirs, words: gap } = required;

  // The card shows the first of them, and they can be thousands.
  const findFaces = (ids: readonly string[]) =>
    required.missing.filter(({ id }) => ids.includes(id)).slice(0, FACES);

  if (withoutTheirs) {
    return {
      faces: findFaces(withoutTheirs.ids),
      kind: "failedLanguage",
      reader: { ...withoutTheirs, ids: [] },
    };
  }

  const reader = gap && (gap.readers.find(({ state }) => state === "missing") ?? gap.readers[0]);

  return gap && reader
    ? {
        faces: findFaces(reader.ids),
        gap: { ...gap, readers: [] },
        kind: "language",
        reader: { ...reader, ids: [] },
      }
    : null;
}
