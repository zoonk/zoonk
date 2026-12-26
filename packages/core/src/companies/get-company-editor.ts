import "server-only";
import {
  BRAND_PROPOSE_SCOPE,
  BRAND_READ_SCOPE,
  type BrandScope,
} from "@zoonk/auth/brand-access-contract";
import { asc, db } from "@zoonk/db";
import { type BrandActor, toBrandActor } from "../brands/_utils/brand-actor";
import { findBrandSubscription } from "../brands/sites/subscription";
import { type BrandRole } from "../brands/team/roles";
import { findTeamsEditor } from "../teams/access/teams-editor";
import {
  type CompanyCaller,
  type CompanyRefusal,
  DASHBOARD_CLIENT,
  getCompanyCaller,
  getToolCaller,
} from "./company-caller";

export type CompanyProduct = "brands" | "teams";

export type CompanyAuthor = CompanyCaller & {
  product: CompanyProduct;
  /** Left out, it's somebody who may do the least. */
  role?: BrandRole;
  seesTeam: boolean;
};

export type CompanyEditor = CompanyAuthor &
  Pick<BrandActor, "role"> & { slug: string; status: "ready"; subscribed: boolean };

type EditorRequest = { organizationId?: string; role: BrandRole; toolScope?: BrandScope };
type Needs = { needsPlan: boolean; proposes: boolean; role: BrandRole };
type EditorResult = CompanyEditor | CompanyRefusal | { status: "subscriptionNeeded" };

export async function findProduct(organizationId: string): Promise<CompanyProduct> {
  const organization = await db.query.organizations.findFirst({
    columns: { kind: true },
    where: { id: organizationId },
  });

  return organization?.kind === "teams" ? "teams" : "brands";
}

async function findBrandEditor(
  caller: CompanyCaller,
  { needsPlan, role }: Needs,
): Promise<EditorResult> {
  const actor = await toBrandActor(caller, role);

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const subscribed = (await findBrandSubscription({ organizationId })) !== null;

  return needsPlan && !subscribed
    ? { status: "subscriptionNeeded" }
    : { ...actor, product: "brands", subscribed };
}

async function toEditor(
  caller: CompanyCaller | CompanyRefusal,
  needs: Needs,
): Promise<EditorResult> {
  if ("status" in caller) {
    return caller;
  }

  return (await findProduct(caller.organizationId)) === "teams"
    ? findTeamsEditor(caller, needs)
    : findBrandEditor(caller, needs);
}

/**
 * Every file that reads or changes a company's content for its dashboard asks here, so another kind of
 * company lets its own people in from this one place. `needsPlan` is for changing content: a company that
 * stopped paying still reads.
 */
export function getCompanyEditor(
  request: EditorRequest & { needsPlan: true },
): Promise<EditorResult>;
export function getCompanyEditor(request: EditorRequest): Promise<CompanyEditor | CompanyRefusal>;
export async function getCompanyEditor({
  needsPlan = false,
  role,
  ...request
}: EditorRequest & { needsPlan?: boolean }): Promise<EditorResult> {
  const caller = await getCompanyCaller(request);
  const isTool = "clientId" in caller && caller.clientId !== DASHBOARD_CLIENT;
  const proposes = isTool && request.toolScope === BRAND_PROPOSE_SCOPE;
  return toEditor(caller, { needsPlan, proposes, role });
}

export async function getToolEditor({
  organizationId,
  proposes,
  role,
}: {
  organizationId?: string;
  proposes: boolean;
  role: BrandRole;
}): Promise<CompanyEditor | CompanyRefusal> {
  const scope = proposes ? BRAND_PROPOSE_SCOPE : BRAND_READ_SCOPE;
  const tool = await getToolCaller(scope, organizationId);

  const editor = await toEditor(tool ?? { status: "unauthorized" }, {
    needsPlan: false,
    proposes,
    role,
  });

  return editor.status === "subscriptionNeeded" ? { status: "forbidden" } : editor;
}

/**
 * Internal workflow bridge. The first owner of a company with a public page, for what its team asked for and a run
 * finishes without them.
 */
export async function getOwnerEditor(
  organizationId: string,
): Promise<CompanyEditor | CompanyRefusal> {
  const owner = await db.query.members.findFirst({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { organizationId, role: "owner" },
  });

  const caller = owner && { clientId: DASHBOARD_CLIENT, organizationId, userId: owner.userId };

  const editor = await toEditor(caller ?? { status: "notFound" }, {
    needsPlan: false,
    proposes: false,
    role: "owner",
  });

  return editor.status === "subscriptionNeeded" ? { status: "forbidden" } : editor;
}
