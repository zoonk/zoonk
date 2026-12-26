import { z } from "zod";
import { type LawCard } from "../../../requirements/requirement-contract";
import { findLawText } from "../../../requirements/rules";
import { type LawReader } from "../../../requirements/where";
import { type Adds } from "../../access/open-door";
import { keepText } from "../texts";

const wordsSchema = z.record(z.string(), z.string());

const keptLawSchema = z.object({
  law: z.object({ name: z.string(), url: z.string() }).nullable(),
  /** Its course's, in every language the card has. */
  name: wordsSchema,
  place: z.object({ country: z.string(), region: z.string().optional() }),
  taught: z.array(wordsSchema),
});

export type KeptLaw = z.output<typeof keptLawSchema>;

/** The name and the link of a law, as its page in the company says them. */
export function nameLaw(card: LawCard, reader: Pick<LawReader, "place">): KeptLaw["law"] {
  const text = findLawText(card, reader);
  return text && { name: text.name, url: text.url };
}

/** What a law said that day, in one place, since a card has no version. Returns its hash. */
export function keepLaw(
  db: Adds<"teamsTexts">,
  { card, reader, taught }: { card: LawCard; reader: LawReader; taught: KeptLaw["taught"] },
): Promise<string> {
  return keepText(db, {
    kind: "card",
    language: "en",
    title: card.name.en,
    words: JSON.stringify({
      law: nameLaw(card, reader),
      name: card.name,
      place: reader.place,
      taught,
    } satisfies KeptLaw),
  });
}

export function readKeptLaw(words: string | undefined): KeptLaw | null {
  return words ? (keptLawSchema.safeParse(JSON.parse(words)).data ?? null) : null;
}
