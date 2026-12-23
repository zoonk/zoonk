import { deliverCourseContent } from "../_shared/course-content-notification";
import { settle } from "../_shared/workflow-report";
import {
  listBilledCompaniesStep,
  reconcileCompanyBillStep,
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

  const companies = await listBilledCompaniesStep();

  await settle(
    "companyBills",
    companies.map((organizationId) => tendBill(organizationId)),
  );

  return { companies: companies.length };
}
