import "server-only";
import { z } from "zod";
import { type RequirementFacts } from "../../../requirements/applies-to";
import { listClocks } from "../../../requirements/clocks";
import { findLawCard } from "../../../requirements/requirements";
import { type Reads } from "../../access/open-door";
import { readPlacedCompany, toRequirementFacts } from "../../required/law-facts";

/**
 * What a law says of giving its course, for each group of people it names there. `days` is how many somebody new has.
 * The first group is the one most people are in. Null: no law asks for it.
 */
export const lawGivingSchema = z
  .object({
    cardId: z.string(),
    groups: z
      .array(
        z.object({
          days: z.int().nullable(),
          everyMonths: z.int().nullable(),
          id: z.string(),
          isEveryone: z.boolean(),
          who: z.record(z.string(), z.string()),
        }),
      )
      .min(1),
  })
  .nullable();

export type LawGiving = z.output<typeof lawGivingSchema>;

export function getLawGiving(cardId: string | null, facts: RequirementFacts): LawGiving {
  const card = cardId ? findLawCard(cardId) : null;

  return (
    card && {
      cardId: card.id,
      groups: listClocks(card, facts).map(({ dueInDays, everyMonths, groupId }) => {
        const group = card.groups.find(({ id }) => id === groupId);

        return {
          days: dueInDays,
          everyMonths,
          id: groupId,
          isEveryone: group?.isEveryone === true,
          who: group?.who ?? {},
        };
      }),
    }
  );
}

type LawsDb = Parameters<typeof readPlacedCompany>[0] & Reads<"teamsTrainings">;

export async function readLawGiving(db: LawsDb, cardId: string | null): Promise<LawGiving> {
  return cardId ? getLawGiving(cardId, toRequirementFacts(await readPlacedCompany(db))) : null;
}

type Given = {
  everyMonths?: number | null;
  lawGroup?: string;
  what: { kind: string; trainingId?: string | null };
};

/**
 * Who it says they are, and every so many months as somebody said, or, when nobody did, as the law asks of them.
 * A group the law doesn't have there is nobody's. Null: once.
 */
export async function readRule(
  db: LawsDb,
  { everyMonths, lawGroup, what }: Given,
): Promise<{ everyMonths: number | null; lawGroup: string | null }> {
  const said = { everyMonths: everyMonths ?? null, lawGroup: null };

  if (!what.trainingId) {
    return said;
  }

  const training = await db.query.teamsTrainings.findFirst({
    columns: { cardId: true },
    where: { id: what.trainingId },
  });

  const law = await readLawGiving(db, training?.cardId ?? null);
  const group = law?.groups.find(({ id }) => id === lawGroup) ?? law?.groups[0];

  return group
    ? {
        everyMonths: everyMonths === undefined ? group.everyMonths : everyMonths,
        lawGroup: group.id,
      }
    : said;
}
