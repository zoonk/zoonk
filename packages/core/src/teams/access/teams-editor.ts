import "server-only";
import { prisma } from "@zoonk/db";
import { type BrandRole } from "../../brands/team/roles";
import { type CompanyCaller, type CompanyRefusal } from "../../companies/company-caller";
import { type CompanyEditor } from "../../companies/get-company-editor";
import { hasLivePlan } from "../has-live-plan";
import { type TeamsNeed, findTeamsActor, holdsNeed } from "./teams-actor";

/** What the shared editor calls each role, and what it takes here: whoever writes courses edits them. */
const NEEDED: Record<BrandRole, TeamsNeed> = { admin: "runs", member: "writes", owner: "owns" };

/** Somebody alone has one free course, which they change like any other. */
async function isAlone(organizationId: string): Promise<boolean> {
  const people = await prisma.teamsStay.count({ where: { organizationId, toDay: null } });
  return people < 2;
}

async function mayPropose(organizationId: string): Promise<boolean> {
  const company = await prisma.teamsCompany.findUnique({
    select: { aiProposes: true },
    where: { organizationId },
  });

  return company?.aiProposes === true;
}

/**
 * Whoever changes a team's courses, for the editor, the reviews and the change engine that every kind of
 * company shares. Everything a Teams company has is its people's alone, so there's nothing to hide from the
 * AI of somebody who may read it. Whether that AI suggests changes is the company's switch.
 */
export async function findTeamsEditor(
  caller: CompanyCaller,
  { needsPlan, proposes, role }: { needsPlan: boolean; proposes: boolean; role: BrandRole },
): Promise<CompanyEditor | CompanyRefusal | { status: "subscriptionNeeded" }> {
  const actor = await findTeamsActor(prisma, caller);

  if (!actor) {
    return { status: "notFound" };
  }

  const { clientId, organizationId, userId } = actor;

  if (!holdsNeed(actor, NEEDED[role]) || (proposes && !(await mayPropose(organizationId)))) {
    return { status: "forbidden" };
  }

  const subscribed = await hasLivePlan(organizationId);

  if (needsPlan && !subscribed && !(await isAlone(organizationId))) {
    return { status: "subscriptionNeeded" };
  }

  const held: BrandRole[] = ["owner", "admin", "member"];

  return {
    clientId,
    organizationId,
    product: "teams",
    role: held.find((one) => holdsNeed(actor, NEEDED[one])) ?? "member",
    seesTeam: true,
    slug: `teams-${organizationId}`,
    status: "ready",
    subscribed,
    userId,
  };
}
