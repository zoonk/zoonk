import { z } from "zod";
import { listAsks } from "../../../requirements/list-asks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { listRules } from "../../../requirements/rules";
import { type LawReader } from "../../../requirements/where";
import { type OurTraining } from "../our-trainings";
import { rulesSchema } from "./rules-schema";
import { getWayHere, wayHereSchema } from "./way-taught";

export const lawSchema = z.object({
  askIds: z.array(z.string()),
  cardId: z.string(),
  rules: rulesSchema,
  taught: wayHereSchema,
});

export function readLaw(
  card: LawCard,
  { ours, reader }: { ours: ReadonlyMap<string, OurTraining>; reader: LawReader },
): z.input<typeof lawSchema> {
  return {
    askIds: listAsks(card, reader).map(({ id }) => id),
    cardId: card.id,
    rules: listRules(card, reader),
    taught: getWayHere(card, { ours, reader }),
  };
}
