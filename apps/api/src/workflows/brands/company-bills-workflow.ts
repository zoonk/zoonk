import { deliverCourseContent } from "../_shared/course-content-notification";
import { settle } from "../_shared/workflow-report";
import {
  hearPausesStep,
  listBilledCompaniesStep,
  reconcileCompanyBillStep,
  saveExchangeRatesStep,
  sendBillNoticesStep,
} from "./steps/company-bill-steps";

async function tendBill(organizationId: string): Promise<void> {
  await deliverCourseContent(reconcileCompanyBillStep(organizationId));
  await sendBillNoticesStep(organizationId);
}

/**
 * Every hour, so a renewal whose event we missed still gets its usage before Stripe finalizes it an
 * hour after making it. One company's failure leaves the others to go on.
 */
export async function companyBillsWorkflow() {
  "use workflow";

  // A bank that doesn't answer leaves yesterday's rate, which is enough to open a month.
  await settle("exchangeRates", [saveExchangeRatesStep()]);
  // Each bill asks for its own card's again, so one that fails here only comes an hour later.
  await settle("stripePauses", [hearPausesStep()]);
  const companies = await listBilledCompaniesStep();

  await settle(
    "companyBills",
    companies.map((organizationId) => tendBill(organizationId)),
  );

  return { companies: companies.length };
}
