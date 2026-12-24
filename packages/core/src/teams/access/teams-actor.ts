import "server-only";
import { type BrandScope } from "@zoonk/auth/brand-access-contract";
import { type TeamsPerson, type TransactionClient, prisma } from "@zoonk/db";
import {
  type CompanyCaller,
  type CompanyRefusal,
  DASHBOARD_CLIENT,
  getCompanyCaller,
} from "../../companies/company-caller";
import { type OwnScope } from "./own-db";
import { type TeamsReach } from "./reach";

type TeamsRole = TeamsPerson["role"];

/**
 * What a capability asks for. Leading a team is a mark on that team, and whoever runs the company leads all.
 * `works`: anybody who works there gets to ask, and the capability answers only who it's about, such as whoever
 * keeps a course right.
 */
export type TeamsNeed = "leads" | "works" | Exclude<TeamsRole, "learns">;

export type TeamsActor = OwnScope & {
  /** Who is asking: themselves in the app, or an AI in their name. */
  clientId: string;
  /** The teams they lead. */
  leads: readonly string[];
  name: string;
  role: TeamsRole;
  /** Their AI may be told who somebody is. A person always is. */
  seesNames: boolean;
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

/** `address` is what the company's pages carry: `/c/<address>`. */
type FoundActor = TeamsActor & { address: string };

type ActorResult = CompanyRefusal | (TeamsActor & { status: "ready" });

/**
 * What somebody is at a company today: on its list with an open stay, and said yes to. Anybody else gets the
 * answer of a company that doesn't exist.
 */
export async function findTeamsActor(
  db: TransactionClient,
  { clientId, organizationId, userId }: CompanyCaller,
): Promise<FoundActor | null> {
  const person = await db.teamsPerson.findFirst({
    include: {
      company: { select: { address: true, aiProposes: true, aiSeesNames: true } },
      groups: { select: { groupId: true }, where: { leads: true } },
    },
    where: {
      approvedAt: { not: null },
      leftOn: null,
      organizationId,
      stays: { some: { toDay: null } },
      userId,
    },
  });

  return (
    person && {
      address: person.company.address,
      clientId,
      leads: person.groups.map(({ groupId }) => groupId),
      name: person.name,
      // The company that matched, never what was sent: an untyped caller could send a filter instead of an id.
      organizationId: person.organizationId,
      personId: person.id,
      role: person.role,
      seesNames: clientId === DASHBOARD_CLIENT || person.company.aiSeesNames,
      userId,
    }
  );
}

/** Who is asking for a company in this request and what they are there, all read again. */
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

  const actor = await findTeamsActor(prisma, caller);
  return actor ? { ...actor, status: "ready" } : { status: "notFound" };
}

/** Whose records a capability about people opens for this person. */
export async function findReach(
  db: TransactionClient,
  { leads, organizationId, role }: TeamsActor,
): Promise<TeamsReach> {
  if (RANK[role] >= RANK.runs) {
    return { kind: "everyone" };
  }

  if (leads.length === 0) {
    return { kind: "nobody" };
  }

  const people = await db.teamsGroupPerson.findMany({
    distinct: ["personId"],
    select: { personId: true },
    where: { groupId: { in: [...leads] }, organizationId },
  });

  return { groupIds: leads, kind: "teams", personIds: people.map(({ personId }) => personId) };
}
