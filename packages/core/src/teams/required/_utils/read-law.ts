import { z } from "zod";
import { getWayTaught } from "../../../requirements/course-hours";
import { findLawCard } from "../../../requirements/requirements";
import { getLawDates } from "../law-dates";
import { toRequirementFacts } from "../law-facts";
import { listAsks } from "./list-asks";

export const lawSchema = z.object({
  /** What it asks of a company like this one, by the lines of its card. */
  askIds: z.array(z.string()),
  cardId: z.string(),
  everyMonths: z.int().nullable(),
  isCompanysChoice: z.boolean(),
  taught: z.enum(["elsewhere", "here", "inPerson"]),
});

/** The law a course answers while it's still ours, which has no lessons of the company's to list. */
export function readLaw(
  { cardId }: { cardId: string },
  company: Parameters<typeof toRequirementFacts>[0],
): z.input<typeof lawSchema> | null {
  const card = findLawCard(cardId);

  if (!card) {
    return null;
  }

  const facts = toRequirementFacts(company);
  const { everyMonths, isCompanysChoice } = getLawDates(card, facts);

  return {
    askIds: listAsks(card, facts).map(({ id }) => id),
    cardId,
    everyMonths,
    isCompanysChoice,
    taught: getWayTaught(card, facts),
  };
}
