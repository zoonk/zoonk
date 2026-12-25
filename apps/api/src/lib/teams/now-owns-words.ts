import { getBillingPath } from "@zoonk/core/teams/money/billing-paths";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written } from "./message-parts";

/** That the last owner deleted their account is theirs to say, so it says they left. */
export async function writeNowOwns({ company, locale }: Written<"nowOwns">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: {
      label: t({
        description:
          "Button in an email to whoever became a company's owner. Opens its plan and its bills.",
        message: "See the plan and bills",
      }),
      path: getBillingPath(company.address),
    },
    lines: [
      t({
        description:
          "Email to somebody who ran a company's training and is its owner from now. {company} is a company's name.",
        message:
          "The last owner of {company} left, and you’ve run it the longest. You can change the plan, add another owner or close the company.",
        values: { company: company.name },
      }),
    ],
    subject: t({
      description: "Email subject. {company} is a company's name.",
      message: "You’re the owner of {company} now",
      values: { company: company.name },
    }),
  };
}
