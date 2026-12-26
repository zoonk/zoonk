import "server-only";
import { type BrandScope } from "@zoonk/auth/brand-access-contract";
import { type TeamsPerson, type TransactionClient, db } from "@zoonk/db";
import {
  type CompanyCaller,
  type CompanyRefusal,
  DASHBOARD_CLIENT,
  getCompanyCaller,
} from "../../companies/company-caller";
import { openEarlierRows } from "./earlier-rows";
import { type OwnScope } from "./own-db";
import { type TeamsReach } from "./reach";
import { stillHere } from "./still-here";

type TeamsRole = TeamsPerson["role"];

/**
 * Leading a team is a mark on that team, and whoever runs the company leads all. `works`: anybody who works
 * there gets to ask, and the capability answers only who it's about, such as whoever keeps a course right.
 */
export type TeamsNeed = "leads" | "works" | Exclude<TeamsRole, "learns">;

export type TeamsActor = OwnScope & {
  clientId: string;
  leads: readonly string[];
  name: string;
  role: TeamsRole;
  /** Their AI may be told who somebody is. A person always is. */
  seesNames: boolean;
  /** In the session that asks, never another of theirs. Null: not known, or nobody's session. */
  signedInWith: string | null;
};

const RANK: Record<TeamsRole, number> = { learns: 0, owns: 3, runs: 2, writes: 1 };

export function holdsNeed({ leads, role }: Pick<TeamsActor, "leads" | "role">, need: TeamsNeed) {
  switch (need) {
    case "works":
      return true;
    case "leads":
      return leads.length > 0 || RANK[role] >= RANK.runs;
    case "writes":
    case "runs":
    case "owns":
      return RANK[role] >= RANK[need];
    default:
      return need satisfies never;
  }
}

export type FoundActor = TeamsActor & {
  address: string;
  /** Theirs is null while they're where their company is. */
  timeZones: { company: string; theirs: string | null };
};

type ActorResult = CompanyRefusal | (TeamsActor & { status: "ready" });

/**
 * On the company's list with an open stay, and said yes to. Anybody else gets the answer of a company that
 * doesn't exist.
 */
export async function findTeamsActor(
  client: TransactionClient,
  { clientId, organizationId, signedInWith = null, userId }: CompanyCaller,
): Promise<FoundActor | null> {
  const person = await client.query.teamsPeople.findFirst({
    where: {
      ...stillHere(),
      approvedAt: { isNotNull: true },
      organizationId,
      stays: { toDay: { isNull: true } },
      userId,
    },
    with: {
      company: { columns: { address: true, aiSeesNames: true, timeZone: true } },
      groups: { columns: { groupId: true }, where: { leads: true } },
    },
  });

  return person
    ? {
        address: person.company.address,
        clientId,
        leads: person.groups.map(({ groupId }) => groupId),
        name: person.name,
        // The company that matched, never what was sent: an untyped caller could send a filter instead of an id.
        organizationId: person.organizationId,
        personId: person.id,
        role: person.role,
        seesNames: clientId === DASHBOARD_CLIENT || person.company.aiSeesNames,
        signedInWith,
        timeZones: { company: person.company.timeZone, theirs: person.timeZone },
        userId,
      }
    : null;
}

export async function getTeamsActor({
  organizationId,
  toolScope,
}: {
  organizationId: string;
  /** What an AI's connection needs. Without it only a signed-in person passes. */
  toolScope?: BrandScope;
}): Promise<ActorResult> {
  const caller = await getCompanyCaller({ organizationId, toolScope });

  if ("status" in caller) {
    return caller;
  }

  const actor = await findTeamsActor(db, caller);
  return actor ? { ...actor, status: "ready" } : { status: "notFound" };
}

export async function findReach(
  client: TransactionClient,
  { leads, organizationId, role }: TeamsActor,
): Promise<TeamsReach> {
  if (RANK[role] >= RANK.runs) {
    return { kind: "everyone" };
  }

  if (leads.length === 0) {
    return { kind: "nobody" };
  }

  const led = { groups: { groupId: { in: [...leads] } }, organizationId };

  const [people, here] = await Promise.all([
    client.query.teamsPeople.findMany({ columns: { id: true }, where: led }),
    client.query.teamsPeople.findMany({
      columns: { id: true, userId: true },
      where: { ...led, ...stillHere(), approvedAt: { isNotNull: true } },
    }),
  ]);

  // Whoever joined again brings their certificates from before, whichever team they were in.
  const earlier = await openEarlierRows(client, organizationId).findEarlier(here);

  return {
    earlierIds: [...earlier.keys()],
    groupIds: leads,
    kind: "teams",
    personIds: people.map(({ id }) => id),
  };
}
