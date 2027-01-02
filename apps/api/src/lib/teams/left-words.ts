import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written } from "./message-parts";

/** For whoever leaves a company, to the account that's theirs. */
export async function writeLeft({
  company,
  facts: { certificates, hasLeft },
  locale,
}: Written<"left">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: {
      label: t({
        description:
          "Button in an email to somebody who leaves a company. Opens their certificates of the courses they finished there.",
        message: "{count, plural, one {Save your certificate} other {Save your certificates}}",
        values: { count: certificates },
      }),
      path: hasLeft ? `/left/${company.address}` : `/c/${company.address}/leaving`,
    },
    lines: [
      t({
        description:
          "Email to somebody who leaves a company, over a button that opens their certificates. {company} deletes its copies when it wants to, and theirs go with them.",
        message:
          "{count, plural, one {Your certificate opens here for as long as {company} keeps it. Save it, and it stays with you.} other {Your certificates open here for as long as {company} keeps them. Save them, and they stay with you.}}",
        values: { company: company.name, count: certificates },
      }),
    ],
    subject: t({
      description: "Email subject, for somebody who leaves a company. {company} is its name.",
      message: "What you finished at {company}",
      values: { company: company.name },
    }),
  };
}
