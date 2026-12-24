import "server-only";
import {
  cancelCompanyPlan,
  openBillingPortal,
  resumeCompanyPlan,
  subscribeCompany,
} from "../billing/billing-actions";
import { setMonthlyLimit } from "../billing/set-monthly-limit";
import { setToolsSeeTeam } from "../connections/set-tools-see-team";
import { connectDomain, disconnectDomain } from "../domains/actions";
import { payForApplicants } from "../openings/pay-for-applicants";
import { addPageLanguage } from "../pages/add-page-language";
import { changeAddress } from "../pages/change-address";
import { exportPeople } from "../people/export-people";
import { lowerMemberRole, makeAdmin, makeOwner } from "../team/change-member-role";
import { inviteAdmin, inviteMember, inviteOwner } from "../team/invite-member";
import { removeMember } from "../team/remove-member";

/**
 * What can wait for a passkey. A new one goes here, and the approval page won't compile until it has
 * words for it.
 */
export const APPROVED_ACTIONS = {
  addPageLanguage,
  changeAddress,
  exportPeople,
  inviteAdmin,
  inviteOwner,
  makeAdmin,
  makeOwner,
  payForApplicants,
  setMonthlyLimit,
} as const;

/** What a person's own press always does at once, and no tool can ask for. */
export const DIRECT_ACTIONS = {
  cancelCompanyPlan,
  connectDomain,
  disconnectDomain,
  inviteMember,
  lowerMemberRole,
  openBillingPortal,
  removeMember,
  resumeCompanyPlan,
  setToolsSeeTeam,
  subscribeCompany,
} as const;

type Approved = typeof APPROVED_ACTIONS;
type Actions = Approved & typeof DIRECT_ACTIONS;

export type ApprovedActionKind = keyof Approved;
export type BrandActionKind = keyof Actions;

type Bound<Kind extends BrandActionKind> = NonNullable<ReturnType<Actions[Kind]["bind"]>>;

type ApprovedBound<Kind extends ApprovedActionKind> = NonNullable<
  ReturnType<Approved[Kind]["bind"]>
>;

export type BrandActionInput = {
  [Kind in BrandActionKind]: { input: Bound<Kind>["input"]; kind: Kind };
}[BrandActionKind];

export type ApprovedActionInput = Extract<BrandActionInput, { kind: ApprovedActionKind }>;

export type BrandActionReview = {
  [Kind in ApprovedActionKind]: {
    details: Extract<
      Awaited<ReturnType<ApprovedBound<Kind>["read"]>>,
      { details: unknown }
    >["details"];
    kind: Kind;
  };
}[ApprovedActionKind];
