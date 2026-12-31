import { type FixScope } from "../../../content-fixes/_utils/fix-scope";
import { type BrandActor, DASHBOARD_CLIENT } from "../../_utils/brand-actor";

export function companyScope({
  organizationId,
  seesTeam,
}: BrandActor): Extract<FixScope, { kind: "company" }> {
  return { kind: "company", organizationId, seesTeam };
}

/** The scope of whoever makes a change; approving someone else's takes `companyScope`. */
export function authorScope(actor: BrandActor): FixScope {
  return { ...companyScope(actor), byHand: actor.clientId === DASHBOARD_CLIENT };
}
