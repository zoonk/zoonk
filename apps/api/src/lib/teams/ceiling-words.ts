import { formatPrice } from "@zoonk/utils/currency";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written } from "./message-parts";

/** What whoever runs a company reads when its AI is close to stopping until its first bill is paid, or stopped. */
export async function writeCeiling({
  company,
  facts: { ceilingCents, currency, state, until, usedCents },
  locale,
}: Written<"ceiling">): Promise<MessageWords> {
  const t = await getExtracted({ locale });
  const ceiling = formatPrice(ceilingCents, currency, locale);

  const day =
    until &&
    new Intl.DateTimeFormat(getFormattingLocale(locale), {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(until);

  const paused = day
    ? t({
        description: "Email to whoever runs a company. {day} is a day, such as December 29.",
        message: "AI is paused until your first bill is paid, on {day}.",
        values: { day },
      })
    : t("AI is paused until your first bill is paid.");

  const near = t({
    description:
      "Email to whoever runs a company that didn't pay a bill yet. Both are amounts of money.",
    message:
      "Your team has used {used} of AI. Until your first bill is paid, it can use up to {ceiling}.",
    values: { ceiling, used: formatPrice(usedCents, currency, locale) },
  });

  const more = t({
    description:
      "In an email, over the button “See your AI”. The page it opens has a button called “Talk to us”.",
    message: "Need more before that? Open your AI page and tap “Talk to us”.",
  });

  return {
    action: {
      label: t({
        description: "Button in an email. Opens the page with what a company's AI costs.",
        message: "See your AI",
      }),
      path: `/c/${company.address}/settings/ai`,
    },
    lines:
      state === "reached"
        ? [
            paused,
            t("What has a date still starts, and what people already started goes on."),
            more,
          ]
        : [near, more],
    subject:
      state === "reached"
        ? t({
            description: "Email subject. {company} is a company's name.",
            message: "AI is paused at {company}",
            values: { company: company.name },
          })
        : t({
            description: "Email subject. {company} is a company's name.",
            message: "{company} is close to the AI it can use for now",
            values: { company: company.name },
          }),
  };
}
