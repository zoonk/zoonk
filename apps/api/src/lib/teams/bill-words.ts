import { getBillingPath } from "@zoonk/core/teams/money/billing-paths";
import { formatPrice } from "@zoonk/utils/currency";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written } from "./message-parts";

/** What a company's owner reads about its bill and its limit. */
export async function writeBill({
  company,
  facts,
  locale,
}: Written<"bill">): Promise<MessageWords> {
  const t = await getExtracted({ locale });
  const spent = formatPrice(facts.aiCents, facts.currency, locale);
  const limit = formatPrice(facts.limitCents ?? 0, facts.currency, locale);

  const day = new Intl.DateTimeFormat(getFormattingLocale(locale), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(facts.until);

  const said = {
    limitNear: {
      line: t({
        description: "Email to a company's owner. Both are amounts of money, for AI this month.",
        message: "Your team has used {spent} of the {limit} you set for this month.",
        values: { limit, spent },
      }),
      subject: t({
        description: "Email subject. {company} is a company's name.",
        message: "{company} is close to its limit on AI",
        values: { company: company.name },
      }),
    },
    limitReached: {
      line: t({
        description:
          "Email to a company's owner, whose limit on AI is full. {limit} is an amount of money.",
        message:
          "You set {limit} a month. New lessons, new practice and help in lessons wait for next month. What has a date still starts, and what people already started goes on.",
        values: { limit },
      }),
      subject: t({
        description: "Email subject. {company} is a company's name.",
        message: "{company} reached its limit on AI",
        values: { company: company.name },
      }),
    },
    paymentFailed: {
      line: t({
        description: "Email to a company's owner. {day} is a day, such as December 29.",
        message:
          "Update your card by {day}. After that, nothing new starts until it’s paid. Everybody keeps what they already have.",
        values: { day },
      }),
      subject: t({
        description: "Email subject. {company} is a company's name.",
        message: "{company}’s payment didn’t go through",
        values: { company: company.name },
      }),
    },
    usageJump: {
      line: t({
        description: "Email to a company's owner who set no limit. {spent} is an amount of money.",
        message: "It’s at {spent} so far. You can set a limit whenever you want.",
        values: { spent },
      }),
      subject: t({
        description: "Email subject. {company} is a company's name.",
        message: "{company} is using much more AI than last month",
        values: { company: company.name },
      }),
    },
  }[facts.what];

  return {
    action: {
      label: t({
        description: "Button in an email to a company's owner. Opens the company's bill.",
        message: "Open billing",
      }),
      path: getBillingPath(company.address),
    },
    lines: [said.line],
    subject: said.subject,
  };
}
