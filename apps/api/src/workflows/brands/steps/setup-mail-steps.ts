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

export async function sendWaitingMailStep(): Promise<void> {
  "use step";
  await sendAll(await claimWaitingMail());
}
