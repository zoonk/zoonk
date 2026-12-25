import "server-only";
import { z } from "zod";
import { type RequirementFacts } from "../../../requirements/applies-to";
import { findLawCard } from "../../../requirements/requirements";
import { type TeamsReads } from "../../access/door-table";
import { getLawDates } from "../../required/law-dates";
import { readPlacedCompany, toRequirementFacts } from "../../required/law-facts";

/** What a law says of giving its course. `days` is how many somebody new has. Null: no law asks for it. */
export const lawGivingSchema = z
  .object({ days: z.int().nullable(), everyMonths: z.int().nullable(), everyone: z.boolean() })
  .nullable();

export type LawGiving = z.output<typeof lawGivingSchema>;

export function getLawGiving(cardId: string | null, facts: RequirementFacts): LawGiving {
  const card = cardId ? findLawCard(cardId) : null;

  if (!card) {
    return null;
  }

  const { dueInDays, everyMonths } = getLawDates(card, facts);

  return {
    days: dueInDays,
    everyMonths,
    everyone: card.who.conditions.every(({ roles }) => !roles),
  };
}

type LawsDb = Parameters<typeof readPlacedCompany>[0] & {
  teamsTraining: Pick<TeamsReads<"TeamsTraining">, "findFirst">;
};

export async function readLawGiving(db: LawsDb, cardId: string | null): Promise<LawGiving> {
  return cardId ? getLawGiving(cardId, toRequirementFacts(await readPlacedCompany(db))) : null;
}

/** Every so many months as somebody said, or, when nobody did, as its law asks. Null: once. */
export async function readOften(
  db: LawsDb,
  {
    everyMonths,
    what,
  }: { everyMonths?: number | null; what: { kind: string; trainingId?: string | null } },
): Promise<number | null> {
  if (everyMonths !== undefined || !what.trainingId) {
    return everyMonths ?? null;
  }

  const training = await db.query.teamsTrainings.findFirst({
    columns: { cardId: true },
    where: { id: what.trainingId },
  });

  const law = await readLawGiving(db, training?.cardId ?? null);
  return law && law.everyMonths;
}
