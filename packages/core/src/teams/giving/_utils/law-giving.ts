import "server-only";
import { type TeamsAssignment, foundRow } from "@zoonk/db";
import { z } from "zod";
import { type DueIn, listClocks, listGroups } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type LawReader } from "../../../requirements/where";
import { type Reads } from "../../access/open-door";
import { type ReadLaw, type TrackedLaw, findLaw, readLawRound } from "../../required/law-reader";

const dueInSchema = z
  .object({ count: z.int(), unit: z.enum(["days", "months"]) })
  .nullable() satisfies z.ZodType<DueIn | null>;

/** The questions a law has about people that no list answers, such as who is under 18. */
export const askedSchema = z.array(
  z.object({ id: z.string(), question: z.record(z.string(), z.string()) }),
);

/**
 * What a law says of giving its course, for each group of people it names there. `dueIn` is how long somebody new has.
 * The first group is the one most people are in. Null: no law asks for it.
 */
export const lawGivingSchema = z
  .object({
    /** What only the company can say of its people, each asked once and by name. */
    asked: askedSchema,
    cardId: z.string(),
    groups: z
      .array(
        z.object({
          dueIn: dueInSchema,
          everyMonths: z.int().nullable(),
          id: z.string(),
          isEveryone: z.boolean(),
          /** It turns on which of the law's schedules is theirs, so no date is proposed. */
          isUndecided: z.boolean(),
          who: z.record(z.string(), z.string()),
        }),
      )
      .min(1),
  })
  .nullable();

export type LawGiving = z.output<typeof lawGivingSchema>;

export function getLawGiving(card: LawCard, reader: LawReader): NonNullable<LawGiving> {
  const clockOf = new Map(listClocks(card, reader).map((clock) => [clock.groupId, clock]));
  const groups = listGroups(card, reader);

  return {
    asked: groups.flatMap(({ id, question }) => (question ? [{ id, question }] : [])),
    cardId: card.id,
    groups: groups
      .filter(({ question }) => !question)
      .map(({ id, isEveryone = false, who }) => ({
        dueIn: clockOf.get(id)?.dueIn ?? null,
        everyMonths: clockOf.get(id)?.everyMonths ?? null,
        id,
        isEveryone,
        isUndecided: clockOf.get(id)?.often === "undecided",
        who,
      })),
  };
}

type LawsDb = Reads<"teamsCompanies" | "teamsTrainings">;

export async function readLawGiving(
  db: LawsDb,
  training: TrackedLaw | undefined,
): Promise<LawGiving> {
  const law =
    training?.cardId && findLaw(foundRow(await db.query.teamsCompanies.findFirst()), training);

  return law ? getLawGiving(law.card, law.reader) : null;
}

/** Null for what no law asks for. */
export async function findGivenLaw(
  db: LawsDb,
  what: { trainingId?: string | null },
): Promise<ReadLaw | null> {
  const training = what.trainingId
    ? await db.query.teamsTrainings.findFirst({ where: { id: what.trainingId } })
    : null;

  return training?.cardId
    ? findLaw(foundRow(await db.query.teamsCompanies.findFirst()), training)
    : null;
}

type Given = {
  everyMonths?: number | null;
  lawGroup?: string;
  what: { kind: string; trainingId?: string | null };
};

type Rule = Pick<TeamsAssignment, "everyMonths" | "isRoundPicked" | "lawGroup">;

/**
 * Who it says they are, and every so many months as somebody said, or, when nobody did, as the law asks of them.
 * A group the law doesn't have there is nobody's. Null: once.
 */
export async function readRule(db: LawsDb, { everyMonths, lawGroup, what }: Given): Promise<Rule> {
  const said = {
    everyMonths: everyMonths ?? null,
    isRoundPicked: everyMonths !== undefined,
    lawGroup: null,
  };

  if (!what.trainingId) {
    return said;
  }

  const training = await db.query.teamsTrainings.findFirst({
    columns: { cardId: true, lawPlace: true, lawSchedule: true },
    where: { id: what.trainingId },
  });

  const law = await readLawGiving(db, training);
  const group = law?.groups.find(({ id }) => id === lawGroup) ?? law?.groups[0];

  if (!group) {
    return said;
  }

  const company = await db.query.teamsCompanies.findFirst().then(foundRow);
  const asked = readLawRound(company, { lawGroup: group.id, said: [], training }).everyMonths;
  const months = everyMonths === undefined ? asked : everyMonths;
  return { everyMonths: months, isRoundPicked: months !== asked, lawGroup: group.id };
}
