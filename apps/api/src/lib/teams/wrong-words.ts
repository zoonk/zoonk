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
        description:
          "[reply-button] Button in an email: opens the page where somebody answers a colleague.",
        id: "answerAColleague",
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

/** What a colleague said back, about something they were told is wrong or a practice they were shown. */
export async function writeAnswered({
  company,
  facts: { from, path, words },
  locale,
}: Pick<Written<"shownAnswer">, "company" | "facts" | "locale">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: { label: await writeOpen(locale), path: `/c/${company.address}${path}` },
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
