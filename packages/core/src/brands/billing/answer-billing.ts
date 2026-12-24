import "server-only";
import {
  cancelTeamsPlan,
  endTeamsCard,
  openTeamsCheckout,
  openTeamsPortal,
  resumeTeamsPlan,
} from "../../teams/money/teams-checkout";
import { type BillingAnswer, type BillingAsk } from "./billing-ask";
import { reconcileCompanyBill } from "./handle-company-event";
import { listStripeInvoices } from "./list-invoices";
import { hasUnsavedCheckout, settleUnsavedCheckout } from "./settle-checkout";

/** For the API's internal route, whose caller already authorized the ask for this company. */
export async function answerBilling(asked: BillingAsk): Promise<BillingAnswer> {
  const { organizationId } = asked;

  switch (asked.ask) {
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
      await settleUnsavedCheckout(organizationId);
      return { isUnsaved: await hasUnsavedCheckout(organizationId) };
    case "hasUnsavedCheckout":
      return { isUnsaved: await hasUnsavedCheckout(organizationId) };
    case "listInvoices":
      return { invoices: await listStripeInvoices(organizationId) };
    case "reconcile":
      await reconcileCompanyBill(organizationId);
      return {};
    default:
      return asked satisfies never;
  }
}
