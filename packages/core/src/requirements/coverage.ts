import { decidePlace } from "./applies-to";
import { type LawCard, type RequirementPlace } from "./requirement-contract";
import { lawCards } from "./requirements";

/** Members of the European Union whose own laws on training we read, beside what the Union asks everywhere. */
const OWN_LAWS_READ: ReadonlySet<string> = new Set(["DE", "ES", "FR", "IT", "PL", "PT"]);

/**
 * What our list for a place holds, so no page lets it pass for all the law there is. `unionOnly`: what the European
 * Union asks, and nothing of what the country adds. `none`: we read no law of that place.
 */
export function getLawCoverage(place: RequirementPlace): "none" | "ownLaws" | "unionOnly" {
  const here = lawCards.filter(({ places }) => decidePlace(places, place) !== false);

  if (here.length === 0) {
    return "none";
  }

  const isInUnion = here.some(({ places }) => places.some(({ country }) => country === "EU"));
  return isInUnion && !OWN_LAWS_READ.has(place.country) ? "unionOnly" : "ownLaws";
}

/** The day the text we read longest ago was read, so a list never says it's fresher than its oldest line. */
export function getOldestReading(cards: readonly LawCard[]): string | null {
  return cards.flatMap(({ texts }) => texts.map(({ readOn }) => readOn)).toSorted()[0] ?? null;
}
