import "server-only";
import { type TeamsAssignment, foundRow } from "@zoonk/db";
import { z } from "zod";
import { type DueIn, listClocks } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type LawReader } from "../../../requirements/where";
import { type Reads } from "../../access/open-door";
import { type TrackedLaw, findLaw, readLawRound } from "../../required/law-reader";

const dueInSchema = z
  .object({ count: z.int(), unit: z.enum(["days", "months"]) })
  .nullable() satisfies z.ZodType<DueIn | null>;

/**
 * What a law says of giving its course, for each group of people it names there. `dueIn` is how long somebody new has.
 * The first group is the one most people are in. Null: no law asks for it.
 */
export const lawGivingSchema = z
  .object({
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
  return {
    cardId: card.id,
    groups: listClocks(card, reader).map(({ dueIn, everyMonths, groupId, often }) => {
      const group = card.groups.find(({ id }) => id === groupId);

      return {
        dueIn,
        everyMonths,
        id: groupId,
        isEveryone: group?.isEveryone === true,
        isUndecided: often === "undecided",
        who: group?.who ?? {},
      };
    }),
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
  const asked = readLawRound(company, { lawGroup: group.id, training }).everyMonths;
  const months = everyMonths === undefined ? asked : everyMonths;
  return { everyMonths: months, isRoundPicked: months !== asked, lawGroup: group.id };
}
