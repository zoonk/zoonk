import "server-only";
import {
  cancelTeamsPlan,
  endTeamsCard,
  openTeamsCheckout,
  openTeamsPortal,
  resumeTeamsPlan,
} from "../../teams/money/teams-checkout";
import {
  type BillingAnswer,
  type BillingPress,
  type BillingPressAnswer,
  type BillingQuestion,
  type TeamsBillingPress,
} from "./billing-ask";
import { reconcileCompanyBill } from "./handle-company-event";
import { listStripeInvoices } from "./list-invoices";
import { endSubscription, resumeSubscription, startSubscription } from "./manage-subscription";
import { openPortal } from "./open-portal";
import { hasUnsavedCheckout, readLastCheckout, settleUnsavedCheckout } from "./settle-checkout";

/** For the API's internal route, whose caller already authorized the ask for this company. */
export async function answerBilling(
  asked: BillingPress | BillingQuestion | TeamsBillingPress,
): Promise<BillingAnswer | BillingPressAnswer> {
  const { organizationId } = asked;

  switch (asked.ask) {
    case "cancel":
      return endSubscription(organizationId);
    case "cancelTeamsPlan":
      return cancelTeamsPlan(organizationId);
    case "endTeamsCard":
      return endTeamsCard(organizationId);
    case "openTeamsCheckout":
      return openTeamsCheckout(asked);
    case "openTeamsPortal":
      return openTeamsPortal(organizationId);
    case "resumeTeamsPlan":
      return resumeTeamsPlan(organizationId);
    case "confirmCheckout":
      await settleUnsavedCheckout(organizationId, await readLastCheckout(organizationId));
      return { isUnsaved: await hasUnsavedCheckout(organizationId) };
    case "hasUnsavedCheckout":
      return { isUnsaved: await hasUnsavedCheckout(organizationId) };
    case "listInvoices":
      return { invoices: await listStripeInvoices(organizationId) };
    case "openPortal":
      return openPortal(asked);
    case "reconcile":
      await reconcileCompanyBill(organizationId);
      return {};
    case "resume":
      return resumeSubscription(organizationId);
    case "subscribe":
      return startSubscription(asked);
    default:
      return asked satisfies never;
  }
}
