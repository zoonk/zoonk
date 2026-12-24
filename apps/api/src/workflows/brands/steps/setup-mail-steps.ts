import { sendSetupMail } from "@/lib/brands/setup-email";
import {
  type SetupMail,
  claimReadyMail,
  claimWaitingMail,
  returnSetupMail,
} from "@zoonk/core/brands/pages/setup-mail";

async function sendAll(mails: readonly SetupMail[]): Promise<void> {
  await Promise.all(
    mails.map(async (mail) => {
      if ((await sendSetupMail(mail)) === "refused") {
        await returnSetupMail(mail);
      }
    }),
  );
}

export async function sendReadyMailStep(organizationId: string): Promise<void> {
  "use step";
  await sendAll(await claimReadyMail(organizationId));
}

/** The daily sweep's: a ready mail nobody got goes first, so nobody gets both in a day. */
export async function sendOwedMailStep(): Promise<void> {
  "use step";
  await sendAll(await claimReadyMail());
  await sendAll(await claimWaitingMail());
}
