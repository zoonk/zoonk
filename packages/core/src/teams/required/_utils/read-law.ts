import { z } from "zod";
import { findLawCard } from "../../../requirements/requirements";
import { getLawDates } from "../law-dates";
import { toRequirementFacts } from "../law-facts";
import { type OurTraining } from "../our-trainings";
import { listAsks } from "./list-asks";
import { getWayHere } from "./way-taught";

export const lawSchema = z.object({
  askIds: z.array(z.string()),
  cardId: z.string(),
  everyMonths: z.int().nullable(),
  isCompanysChoice: z.boolean(),
  taught: z.enum(["elsewhere", "here", "inPerson", "soon"]),
});

export function readLaw(
  { cardId }: { cardId: string },
  {
    company,
    ours,
  }: { company: Parameters<typeof toRequirementFacts>[0]; ours: ReadonlyMap<string, OurTraining> },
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
    taught: getWayHere(card, { facts, ours }),
  };
}
