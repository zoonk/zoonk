import "server-only";
import { type BillingAnswer, type BillingAsk } from "./billing-ask";
import { reconcileCompanyBill } from "./handle-company-event";
import { listStripeInvoices } from "./list-invoices";
import { hasUnsavedCheckout, settleUnsavedCheckout } from "./settle-checkout";

/** For the API's internal route, whose caller already authorized the ask for this company. */
export async function answerBilling({ ask, organizationId }: BillingAsk): Promise<BillingAnswer> {
  switch (ask) {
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
      return ask satisfies never;
  }
}
