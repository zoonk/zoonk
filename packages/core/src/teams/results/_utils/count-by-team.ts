import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { byName } from "../../people/_utils/by-name";
import { type WorkState } from "./work-state";

export const teamCountSchema = z.object({
  done: z.int(),
  /** Null for whoever is in no team. */
  id: uuidSchema().nullable(),
  name: z.string().nullable(),
  people: z.int(),
});

type TeamCount = z.output<typeof teamCountSchema>;

function toShare({ done, people }: TeamCount): number {
  return done / people;
}

/**
 * The teams with most to go first, and whoever is in none last. Somebody in two teams is in both, so each says what's
 * true of it.
 */
export async function countByTeam(
  client: PeopleDb,
  stateOf: ReadonlyMap<string, WorkState>,
): Promise<TeamCount[]> {
  const [groups, places] = await Promise.all([
    client.query.teamsGroups.findMany({ columns: { id: true, name: true } }),
    client.query.teamsGroupPeople.findMany({ columns: { groupId: true, personId: true } }),
  ]);

  const placesOf = Map.groupBy(places, ({ groupId }) => groupId);
  const placed = new Set(places.map(({ personId }) => personId));

  const count = (personIds: readonly string[]) => {
    const states = personIds.flatMap((id) => stateOf.get(id) ?? []);
    return { done: states.filter((state) => state === "done").length, people: states.length };
  };

  const teams = groups
    .map(({ id, name }) => ({
      ...count(placesOf.get(id)?.map(({ personId }) => personId) ?? []),
      id,
      name,
    }))
    .filter(({ people }) => people > 0)
    .toSorted((a, b) => toShare(a) - toShare(b) || byName(a, b));

  const alone = count([...stateOf.keys()].filter((id) => !placed.has(id)));

  return alone.people > 0 ? [...teams, { ...alone, id: null, name: null }] : teams;
}
