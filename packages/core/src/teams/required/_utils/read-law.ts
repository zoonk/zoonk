import { z } from "zod";
import { findLawCard } from "../../../requirements/requirements";
import { listRules } from "../../../requirements/rules";
import { toRequirementFacts } from "../law-facts";
import { type OurTraining } from "../our-trainings";
import { listAsks } from "./list-asks";
import { rulesSchema } from "./rules-schema";
import { getWayHere, wayHereSchema } from "./way-taught";

export const lawSchema = z.object({
  askIds: z.array(z.string()),
  cardId: z.string(),
  rules: rulesSchema,
  taught: wayHereSchema,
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

  return {
    askIds: listAsks(card, facts).map(({ id }) => id),
    cardId,
    rules: listRules(card, facts),
    taught: getWayHere(card, { facts, ours }),
  };
}
