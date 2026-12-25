import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, openAt } from "./message-parts";

/** Only that it's there: what was said is for them alone, on its page. */
export async function writeShown({
  company,
  facts: { from, path },
  locale,
}: Written<"shown">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: await openAt({ company, locale, path }),
    lines: [
      t({
        description: "Email. Somebody showed the reader one practice conversation they had.",
        message: "You can say one thing back.",
      }),
    ],
    subject: t({
      description:
        "Email subject. {name} picked one of their practice conversations to show the reader.",
      message: "{name} is showing you a practice",
      values: { name: from },
    }),
  };
}
