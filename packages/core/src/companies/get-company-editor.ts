import "server-only";
import { type BrandScope } from "@zoonk/auth/brand-access-contract";
import { type BrandActor, getBrandActor } from "../brands/_utils/brand-actor";
import { findBrandSubscription } from "../brands/sites/subscription";
import { type BrandRole } from "../brands/team/roles";
import { type CompanyCaller, type CompanyRefusal } from "./company-caller";

/** What a change to a company's content needs to know of whoever makes, reads or decides it. */
export type CompanyAuthor = CompanyCaller & { seesTeam: boolean };

export type CompanyEditor = BrandActor & {
  status: "ready";
  /** The company pays now. */
  subscribed: boolean;
};

type EditorRequest = { organizationId?: string; role: BrandRole; toolScope?: BrandScope };

/**
 * Who reads or changes a company's courses, lessons and changes in this request, with at least
 * `role`. Every file that does so for a company's dashboard asks here, so another kind of company
 * lets its own people in from this one place. `needsPlan` is for changing content, which only a
 * company that pays does; one that stopped still reads.
 */
export function getCompanyEditor(
  request: EditorRequest & { needsPlan: true },
): Promise<CompanyEditor | CompanyRefusal | { status: "subscriptionNeeded" }>;
export function getCompanyEditor(request: EditorRequest): Promise<CompanyEditor | CompanyRefusal>;
export async function getCompanyEditor({
  needsPlan = false,
  ...request
}: EditorRequest & { needsPlan?: boolean }): Promise<
  CompanyEditor | CompanyRefusal | { status: "subscriptionNeeded" }
> {
  const actor = await getBrandActor(request);

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const subscribed = (await findBrandSubscription({ organizationId })) !== null;
  return needsPlan && !subscribed ? { status: "subscriptionNeeded" } : { ...actor, subscribed };
}
