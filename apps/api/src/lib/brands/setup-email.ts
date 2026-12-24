import "server-only";
import { type SetupMail } from "@zoonk/core/brands/pages/setup-mail";
import { getExtracted } from "next-intl/server";
import { type OwnersEmail, sendToOwners } from "./owners-email";

async function writeMail({ company, kind, locale }: SetupMail): Promise<OwnersEmail> {
  const t = await getExtracted({ locale });

  switch (kind) {
    case "ready":
      return {
        body: t({
          description:
            "Email to a company's owners once we wrote its courses. Nobody else can open them until the company says so.",
          message: "We wrote your courses. Only you can see them until you go live.",
        }),
        open: t({
          description:
            "Button in an email to a company's owners. Opens the courses we wrote for them.",
          message: "See your academy",
        }),
        title: t({
          description: "Email subject. {company} is the company whose courses are written.",
          message: "The {company} academy is ready",
          values: { company },
        }),
      };
    case "waiting":
      return {
        body: t({
          description:
            "Email to a company's owners who started making its academy a day ago and stopped halfway.",
          message: "Everything you added is saved. Go on from where you stopped.",
        }),
        open: t({
          description:
            "Button in an email to a company's owners. Opens the step where they stopped making its academy.",
          message: "Go on",
        }),
        title: t({
          description:
            "Email subject. {company} is a company whose academy isn't open to its customers yet.",
          message: "The {company} academy isn’t live yet",
          values: { company },
        }),
      };
    default:
      return kind satisfies never;
  }
}

export async function sendSetupMail(mail: SetupMail): Promise<"refused" | "sent"> {
  return sendToOwners({ owners: mail.owners, url: mail.url, words: await writeMail(mail) });
}
