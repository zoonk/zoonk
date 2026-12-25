import { sendBillNotice } from "@/lib/brands/bill-notice-email";
import { sendNewOwnerMail } from "@/lib/brands/new-owner-email";
import { claimBillNotices, returnBillNotice } from "@zoonk/core/brands/billing/bill-notices";
import { keepPagesOwned } from "@zoonk/core/brands/team/keep-owned";
import { claimNewOwnerMail, returnNewOwnerMail } from "@zoonk/core/brands/team/new-owner-mail";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

export async function keepPagesOwnedStep(): Promise<void> {
  "use step";
  await keepPagesOwned();
}

export async function sendNewOwnerMailStep(): Promise<void> {
  "use step";

  const mails = await claimNewOwnerMail();

  await Promise.all(
    mails.map(async (mail) => {
      if ((await sendNewOwnerMail(mail)) === "refused") {
        await returnNewOwnerMail(mail.memberId);
      }
    }),
  );
}

export async function listBilledCompaniesStep(): Promise<string[]> {
  "use step";

  const { listBilledCompanies } = await import("@zoonk/core/brands/billing/handle-company-event");
  return listBilledCompanies();
}

export async function reconcileCompanyBillStep(organizationId: string) {
  "use step";

  const { reconcileCompanyBill } = await import("@zoonk/core/brands/billing/handle-company-event");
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
