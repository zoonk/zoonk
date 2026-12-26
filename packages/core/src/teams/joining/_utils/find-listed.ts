import { type Filter, type TeamsPerson, asc, type tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor, holdsNeed } from "../../access/teams-actor";
import { byName } from "../../people/_utils/by-name";
import { type SameEntry } from "./same-entry";

/** On the company's list, and nobody logged in as them yet. */
const LISTED = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
  userId: { isNull: true },
} satisfies Filter<"teamsPeople">;

const FIRST_TEAM = {
  groups: {
    orderBy: (row: Pick<typeof tables.teamsGroupPeople, "groupId" | "joinedOn">) => [
      asc(row.joinedOn),
      asc(row.groupId),
    ],
    with: { group: { columns: { name: true } } },
  },
} as const;

type Placed = Pick<TeamsPerson, "role"> & { groups: readonly { leads: boolean }[] };

/**
 * An account that becomes somebody on the list gets their role, so nobody hands out one they couldn't give: an owner's
 * is an owner's to give, and whoever only leads a team gives none.
 */
function mayBecome(actor: Pick<TeamsActor, "leads" | "role">, { groups, role }: Placed): boolean {
  return holdsNeed(actor, "runs")
    ? role !== "owns" || actor.role === "owns"
    : role === "learns" && groups.every(({ leads }) => !leads);
}

/** Those this person reaches and may say an account is. */
export async function findListed(
  db: PeopleDb,
  {
    actor,
    where = {},
  }: { actor: Pick<TeamsActor, "leads" | "role">; where?: Filter<"teamsPeople"> },
) {
  const people = await db.query.teamsPeople.findMany({
    where: { AND: [LISTED, where] },
    with: FIRST_TEAM,
  });

  return people.filter((person) => mayBecome(actor, person)).toSorted(byName);
}

export type ListedEntry = Awaited<ReturnType<typeof findListed>>[number];

export const listedEntrySchema = z.object({
  /** Null too for whoever doesn't run the company, whose pages show nobody's. */
  email: z.string().nullable(),
  id: uuidSchema(),
  isExact: z.boolean(),
  name: z.string(),
  team: z.string().nullable(),
});

export function toListedEntry(
  actor: Pick<TeamsActor, "leads" | "role">,
  { isExact, listed: { email, groups, id, name } }: SameEntry<ListedEntry>,
): z.input<typeof listedEntrySchema> {
  return {
    email: holdsNeed(actor, "runs") ? email : null,
    id,
    isExact,
    name,
    team: groups[0]?.group.name ?? null,
  };
}
