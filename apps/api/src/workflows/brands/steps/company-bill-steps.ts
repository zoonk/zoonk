import { sendBillNotice } from "@/lib/brands/bill-notice-email";
import { claimBillNotices, returnBillNotice } from "@zoonk/core/brands/billing/bill-notices";
import {
  listBilledCompanies,
  reconcileCompanyBill,
} from "@zoonk/core/brands/billing/handle-company-event";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

export async function listBilledCompaniesStep(): Promise<string[]> {
  "use step";

  return listBilledCompanies();
}

export async function reconcileCompanyBillStep(organizationId: string) {
  "use step";

  return collectCourseContentTags(() => reconcileCompanyBill(organizationId));
}

export async function sendBillNoticesStep(organizationId: string): Promise<number> {
  "use step";

  const notices = await claimBillNotices(organizationId);

  await Promise.all(
    notices.map(async (notice) => {
      if ((await sendBillNotice(notice)) === "refused") {
        await returnBillNotice(notice);
      }
    }),
  );

  return notices.length;
}
