import { deliverCourseContent } from "../_shared/course-content-notification";
import { settle } from "../_shared/workflow-report";
import { startWaitingRewrites } from "../lessons/start-approved-rewrites";
import { startWaitingLanguages } from "../teams/start-waiting-languages";
import {
  hearPausesStep,
  keepPagesOwnedStep,
  listBilledCompaniesStep,
  reconcileCompanyBillStep,
  saveExchangeRatesStep,
  sendBillNoticesStep,
  sendNewOwnerMailStep,
} from "./steps/company-bill-steps";

async function tendBill(organizationId: string): Promise<void> {
  await deliverCourseContent(reconcileCompanyBillStep(organizationId));
  await sendBillNoticesStep(organizationId);
}

/** A page whose last owner is gone, with a plan or not. */
async function passOnPages(): Promise<void> {
  await keepPagesOwnedStep();
  await sendNewOwnerMailStep();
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

  await settle("companyBills", [
    passOnPages(),
    ...companies.map((organizationId) => tendBill(organizationId)),
  ]);

  // After the bills, so a new month's room counts.
  await settle("waitingWork", [startWaitingRewrites(), startWaitingLanguages()]);

  return { companies: companies.length };
}
