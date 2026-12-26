import "server-only";
import { type NewOwnerMail } from "@zoonk/core/brands/team/new-owner-mail";
import { getExtracted } from "next-intl/server";
import { type OwnersEmail, sendToOwners } from "./owners-email";

async function writeMail({ company, hasPlan, locale }: NewOwnerMail): Promise<OwnersEmail> {
  const t = await getExtracted({ locale });

  const title = t({
    description:
      "Email subject. {company} is the company whose learning site, its academy, this person now owns on Zoonk.",
    message: "You now own the {company} academy",
    values: { company },
  });

  return hasPlan
    ? {
        body: t({
          description:
            "Email to someone who manages a company's academy, now its owner. The plan is the monthly subscription the company pays.",
          message:
            "The last owner’s Zoonk account is closed, so the academy’s plan is now yours to manage. It still uses the card they added.",
        }),
        open: t({
          description: "Button in an email to a company's owners. Opens the company's bill.",
          message: "Open billing",
        }),
        title,
      }
    : {
        body: t({
          description:
            "Email to someone who manages a company's academy, now its owner. The company doesn't pay for a plan yet.",
          message:
            "The last owner’s Zoonk account is closed, so the academy’s team, web address and plan are now yours to manage.",
        }),
        open: t({
          description:
            "Button in an email to a company's owners. Opens the courses we wrote for them.",
          message: "See your academy",
        }),
        title,
      };
}

export async function sendNewOwnerMail(mail: NewOwnerMail): Promise<"refused" | "sent"> {
  return sendToOwners({ owners: [mail.email], url: mail.url, words: await writeMail(mail) });
}
