import { z } from "zod";
import { getWayTaught } from "../../../requirements/course-hours";
import { listAsks } from "../../../requirements/list-asks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { listRules } from "../../../requirements/rules";
import { type LawReader } from "../../../requirements/where";
import { rulesSchema } from "./rules-schema";
import { wayTaughtSchema } from "./way-taught";

export const lawSchema = z.object({
  askIds: z.array(z.string()),
  cardId: z.string(),
  rules: rulesSchema,
  taught: wayTaughtSchema,
});

export function readLaw(card: LawCard, reader: LawReader): z.input<typeof lawSchema> {
  return {
    askIds: listAsks(card, reader).map(({ id }) => id),
    cardId: card.id,
    rules: listRules(card, reader),
    taught: getWayTaught(card, reader),
  };
}
