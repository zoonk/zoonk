import "server-only";
import { openBillingPortal } from "../billing/open-billing-portal";
import { setMonthlyLimit } from "../billing/set-monthly-limit";
import { cancelCompanyPlan, subscribeCompany } from "../billing/subscribe-company";
import { setToolsSeeTeam } from "../connections/set-tools-see-team";
import { connectDomain, disconnectDomain } from "../domains/actions";
import { payForApplicants } from "../openings/pay-for-applicants";
import { addPageLanguage } from "../pages/add-page-language";
import { changeAddress } from "../pages/change-address";
import { exportPeople } from "../people/export-people";
import { changeMemberRole } from "../team/change-member-role";
import { inviteMember } from "../team/invite-member";
import { removeMember } from "../team/remove-member";

/**
 * Every action that needs a passkey. A new one goes here, and the approval page won't compile until
 * it has words for it.
 */
export const BRAND_ACTIONS = {
  addPageLanguage,
  cancelCompanyPlan,
  changeAddress,
  changeMemberRole,
  connectDomain,
  disconnectDomain,
  exportPeople,
  inviteMember,
  openBillingPortal,
  payForApplicants,
  removeMember,
  setMonthlyLimit,
  setToolsSeeTeam,
  subscribeCompany,
} as const;

export type BrandActionKind = keyof typeof BRAND_ACTIONS;

type Bound<Kind extends BrandActionKind> = NonNullable<
  ReturnType<(typeof BRAND_ACTIONS)[Kind]["bind"]>
>;

export type BrandActionInput = {
  [Kind in BrandActionKind]: { input: Bound<Kind>["input"]; kind: Kind };
}[BrandActionKind];

export type BrandActionReview = {
  [Kind in BrandActionKind]: {
    details: Extract<Awaited<ReturnType<Bound<Kind>["read"]>>, { details: unknown }>["details"];
    kind: Kind;
  };
}[BrandActionKind];
