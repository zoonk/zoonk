import "server-only";
import {
  BRAND_PROPOSE_SCOPE,
  BRAND_READ_SCOPE,
  type BrandScope,
} from "@zoonk/auth/brand-access-contract";
import { prisma } from "@zoonk/db";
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

/** Which of our products a company's organization is for, by its kind. */
export type CompanyProduct = "brands" | "teams";

/** What a change to a company's content needs to know of whoever makes, reads or decides it. */
export type CompanyAuthor = CompanyCaller & {
  product: CompanyProduct;
  /** Left out, it's somebody who may do the least. */
  role?: BrandRole;
  seesTeam: boolean;
};

export type CompanyEditor = CompanyAuthor &
  Pick<BrandActor, "role"> & {
    /** The company's name in its own address: of its page, or after `/c/` in Teams. */
    slug: string;
    status: "ready";
    /** The company pays now. */
    subscribed: boolean;
  };

type EditorRequest = { organizationId?: string; role: BrandRole; toolScope?: BrandScope };
/** `proposes`: an AI asks to suggest a change. */
type Needs = { needsPlan: boolean; proposes: boolean; role: BrandRole };
type EditorResult = CompanyEditor | CompanyRefusal | { status: "subscriptionNeeded" };

export async function findProduct(organizationId: string): Promise<CompanyProduct> {
  const organization = await prisma.organization.findUnique({
    select: { kind: true },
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
 * Who reads or changes a company's courses, lessons and changes in this request, with at least
 * `role`. Every file that does so for a company's dashboard asks here, so another kind of company
 * lets its own people in from this one place. `needsPlan` is for changing content, which only a
 * company that pays does; one that stopped still reads.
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

/** The same, for a request only an AI tool or our command line makes. */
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
