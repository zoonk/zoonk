import { type TeamsProof } from "@zoonk/db";
import { findLawCard } from "../../../requirements/requirements";
import { type PlacedCompany, listPossibleFacts } from "../../required/law-facts";
import { getKeepUntil } from "../../work/_utils/write-proof";

/**
 * The last day a law may ask for it, as its card and the company are today: what we knew the day the record was made
 * isn't enough to let it go. Null: no law we know asks. A day that passed asks for nothing anymore.
 */
export function getAskedUntil(
  {
    cardId,
    doneOn,
    keepUntil,
    validUntil: until,
  }: Pick<TeamsProof, "cardId" | "doneOn" | "keepUntil" | "validUntil">,
  {
    company,
    leftOn,
    workplace,
  }: {
    company: PlacedCompany;
    /** Some laws count from this day. */
    leftOn: Date | null;
    workplace: string | null;
  },
): Date | null {
  const card = cardId ? findLawCard(cardId) : null;

  const days = [
    keepUntil,
    ...listPossibleFacts(company, workplace).map((facts) =>
      getKeepUntil({ card, doneOn, facts, leftOn, until }),
    ),
  ].filter((day) => day !== null);

  return days.length > 0 ? new Date(Math.max(...days.map(Number))) : null;
}
