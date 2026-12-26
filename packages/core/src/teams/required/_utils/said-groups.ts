import { type Filter, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { listGroups } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { lawCards } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { byName } from "../../people/_utils/by-name";
import { type ReadLaw } from "../law-reader";

const MOST_GROUPS = 10;
const MOST_PEOPLE = 1000;

/** Who was ticked, for each of the groups a law asks about. Whoever was asked about and isn't here is said not to be. */
export const tickedSchema = z
  .array(z.strictObject({ id: z.string(), personIds: z.array(uuidSchema()).max(MOST_PEOPLE) }))
  .max(MOST_GROUPS);

export type Ticked = z.output<typeof tickedSchema>;

export const saidGroupsSchema = z.array(
  z.object({ id: z.string(), people: z.array(z.object({ id: uuidSchema(), name: z.string() })) }),
);

type SaidGroups = z.output<typeof saidGroupsSchema>;

function listAsked({ card, reader }: ReadLaw): string[] {
  return listGroups(card, reader).flatMap(({ id, question }) => (question ? [id] : []));
}

/** What the company said of somebody, as their law calls it: "People under 18". One group is on several cards. */
export function nameLawGroups(ids: readonly string[]): LawCard["name"][] {
  const groups = lawCards.flatMap((card) => card.groups);
  return ids.flatMap((id) => groups.find((group) => group.id === id)?.who ?? []);
}

/** Whom the company already said it of, so nobody is asked about twice. */
export async function readSaidGroups(
  db: PeopleDb,
  { laws, where }: { laws: readonly (ReadLaw | null)[]; where: Filter<"teamsPeople"> },
): Promise<SaidGroups> {
  const asked = [...new Set(laws.flatMap((law) => (law ? listAsked(law) : [])))];

  if (asked.length === 0) {
    return [];
  }

  const people = await db.query.teamsPeople.findMany({
    columns: { id: true, lawGroups: true, name: true },
    where: { ...where, lawGroups: { arrayOverlaps: asked } },
  });

  return asked.map((id) => ({
    id,
    people: people
      .filter(({ lawGroups }) => lawGroups.includes(id))
      .toSorted(byName)
      .map((person) => ({ id: person.id, name: person.name })),
  }));
}

/** Of `personIds` alone, who are held already. A group its law doesn't ask about there is nobody's. */
export async function saySaidGroups(
  db: PeopleDb,
  { law, personIds, ticked }: { law: ReadLaw | null; personIds: readonly string[]; ticked: Ticked },
): Promise<void> {
  const asked = new Set(law ? listAsked(law) : []);

  await Promise.all(
    ticked
      .filter(({ id }) => asked.has(id))
      .flatMap(({ id, personIds: said }) => {
        const isIn = new Set(said);

        return [
          db
            .update(tables.teamsPeople)
            .set({ lawGroups: sql`array_append(${tables.teamsPeople.lawGroups}, ${id})` })
            .where(
              matching.teamsPeople({
                NOT: { lawGroups: { arrayContains: [id] } },
                id: { in: personIds.filter((one) => isIn.has(one)) },
              }),
            ),
          db
            .update(tables.teamsPeople)
            .set({ lawGroups: sql`array_remove(${tables.teamsPeople.lawGroups}, ${id})` })
            .where(
              matching.teamsPeople({
                id: { in: personIds.filter((one) => !isIn.has(one)) },
                lawGroups: { arrayContains: [id] },
              }),
            ),
        ];
      }),
  );
}
