import "server-only";
import { type SetupMail } from "@zoonk/core/brands/pages/setup-mail";
import { getExtracted } from "next-intl/server";
import { type OwnersEmail, sendToOwners } from "./owners-email";

async function writeMail({ company, locale }: SetupMail): Promise<OwnersEmail> {
  const t = await getExtracted({ locale });

  return {
    body: t({
      description:
        "Email to a company's owners who started making its page a day ago and stopped halfway.",
      message: "Everything you added is saved. Go on from where you stopped.",
    }),
    open: t({
      description:
        "Button in an email to a company's owners. Opens the step where they stopped making its page.",
      message: "Go on",
    }),
    title: t({
      description:
        "Email subject. {company} is a company whose page isn't open to its customers yet.",
      message: "The {company} page isn’t live yet",
      values: { company },
    }),
  };
}

export async function sendSetupMail(mail: SetupMail): Promise<"refused" | "sent"> {
  return sendToOwners({ owners: mail.owners, url: mail.url, words: await writeMail(mail) });
}
