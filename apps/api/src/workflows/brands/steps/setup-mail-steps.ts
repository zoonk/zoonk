import { sendSetupMail } from "@/lib/brands/setup-email";
import {
  type SetupMail,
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

export async function sendOwedMailStep(): Promise<void> {
  "use step";
  await sendAll(await claimWaitingMail());
}
