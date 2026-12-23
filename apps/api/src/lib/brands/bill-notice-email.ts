import "server-only";
import { type OwedBillNotice } from "@zoonk/core/brands/billing/bill-notices";
import { MailerError, sendEmail } from "@zoonk/mailer";
import { formatPrice } from "@zoonk/utils/currency";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

type Words = { body: string; open: string; title: string };

function formatDay(value: string, locale: string): string {
  return new Intl.DateTimeFormat(getFormattingLocale(locale), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}

async function writeNotice(notice: OwedBillNotice): Promise<Words> {
  const { company, kind, locale } = notice;
  const t = await getExtracted({ locale });

  const limit = formatPrice(notice.limitCents ?? 0, "usd", locale);
  const total = formatPrice(notice.totalCents, "usd", locale);

  const open = t({
    description: "Button in an email to a company's owners. Opens the company's bill.",
    message: "Open billing",
  });

  const text: Record<OwedBillNotice["kind"], Omit<Words, "open">> = {
    limitNear: {
      body: t({
        description:
          "Email to a company's owners. {limit} is the monthly limit they chose for the whole bill.",
        message: "Your bill is at {total} of your {limit} limit.",
        values: { limit, total },
      }),
      title: t({
        description: "Email subject. {company} is the company whose bill it is.",
        message: "{company} is close to its monthly limit",
        values: { company },
      }),
    },
    limitReached: {
      body: t({
        description:
          "Email to a company's owners. {limit} is the monthly limit they chose for the whole bill.",
        message:
          "You set a {limit} limit. Until your next billing month, new lessons use each learner’s own Zoonk plan. Lessons already started keep going.",
        values: { limit },
      }),
      title: t({
        description: "Email subject. {company} is the company whose bill it is.",
        message: "{company} reached its monthly limit",
        values: { company },
      }),
    },
    paymentFailed: {
      body: t({
        description: "Email to a company's owners. {date} is a day, such as December 29.",
        message:
          "Update your card by {date}. If you don’t, new lessons use each learner’s own Zoonk plan from then on.",
        values: { date: formatDay(notice.sponsorEndsAt, locale) },
      }),
      title: t({
        description: "Email subject. {company} is the company whose bill it is.",
        message: "{company}’s payment didn’t go through",
        values: { company },
      }),
    },
    usageJump: {
      body: t({
        description: "Email to a company's owners who set no monthly limit.",
        message: "It’s at {total} so far. You can set a monthly limit in Billing.",
        values: { total },
      }),
      title: t({
        description: "Email subject. {company} is the company whose bill it is.",
        message: "{company}’s bill is much higher than last month",
        values: { company },
      }),
    },
  };

  return { ...text[kind], open };
}

function render({ body, open, title }: Words, url: string): string {
  const button =
    "display:inline-block;padding:10px 18px;line-height:24px;border-radius:10px;background:#18181b;color:#fafafa;text-decoration:none;font-weight:600";

  return `<div style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#18181b;max-width:560px"><h1 style="font-size:20px;font-weight:600;margin:0 0 8px">${escapeHtml(title)}</h1><p style="margin:0 0 20px">${escapeHtml(body)}</p><p style="margin:0"><a href="${escapeHtml(url)}" style="${button}">${escapeHtml(open)}</a></p></div>`;
}

/**
 * `refused`: no owner got it. An unknown answer may already be in an inbox, so it counts as sent.
 */
export async function sendBillNotice(notice: OwedBillNotice): Promise<"refused" | "sent"> {
  const words = await writeNotice(notice);

  const results = await Promise.all(
    notice.owners.map((to) =>
      sendEmail({
        htmlBody: render(words, notice.billingUrl),
        subject: words.title,
        textBody: [words.title, words.body, `${words.open}: ${notice.billingUrl}`].join("\n\n"),
        to,
      }),
    ),
  );

  return results.length > 0 && results.every(({ error }) => error instanceof MailerError)
    ? "refused"
    : "sent";
}
