import { deliverCourseContent } from "../_shared/course-content-notification";
import { settle } from "../_shared/workflow-report";
import { startWaitingRewrites } from "../lessons/start-approved-rewrites";
import {
  keepPagesOwnedStep,
  listBilledCompaniesStep,
  reconcileCompanyBillStep,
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

  const companies = await listBilledCompaniesStep();

  await settle("companyBills", [
    passOnPages(),
    ...companies.map((organizationId) => tendBill(organizationId)),
  ]);

  // After the bills, so a new month's room counts.
  await startWaitingRewrites();

  return { companies: companies.length };
}
