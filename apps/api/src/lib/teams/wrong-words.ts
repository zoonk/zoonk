import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, writeOpen } from "./message-parts";

export async function writeWrong({
  company,
  facts: { from, path, words },
  locale,
}: Written<"wrong">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: {
      label: t({
        description: "Button in an email: opens the page where somebody answers a colleague.",
        message: "Answer",
      }),
      path: `/c/${company.address}${path}`,
    },
    lines: [words],
    subject: from
      ? t({
          description: "Email subject. {name} is a colleague who wrote something.",
          message: "{name} wrote to you",
          values: { name: from },
        })
      : t({
          description: "Email subject. A colleague wrote and left their name off.",
          message: "Somebody at work wrote to you",
        }),
  };
}

export async function writeWrongAnswer({
  company,
  facts: { from, words },
  locale,
}: Written<"wrongAnswer">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: { label: await writeOpen(locale), path: `/c/${company.address}` },
    lines: [words],
    subject: from
      ? t({
          description: "Email subject. {name} is a colleague who answered what they wrote.",
          message: "{name} answered you",
          values: { name: from },
        })
      : t({
          description: "Email subject. Somebody at work answered what they wrote.",
          message: "You have an answer",
        }),
  };
}
