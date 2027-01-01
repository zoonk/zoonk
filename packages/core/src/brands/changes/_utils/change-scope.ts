import { DASHBOARD_CLIENT } from "../../../companies/company-caller";
import { type CompanyAuthor } from "../../../companies/get-company-editor";
import { type FixScope } from "../../../content-fixes/_utils/fix-scope";
import { holdsRole } from "../../team/roles";

export function companyScope({
  organizationId,
  product,
  role = "member",
  seesTeam,
}: CompanyAuthor): Extract<FixScope, { kind: "company" }> {
  return { kind: "company", organizationId, product, runs: holdsRole(role, "admin"), seesTeam };
}

/** The scope of whoever makes a change; approving someone else's takes `companyScope`. */
export function authorScope(actor: CompanyAuthor): FixScope {
  return { ...companyScope(actor), byHand: actor.clientId === DASHBOARD_CLIENT };
}
