import "server-only";
import { type OwedBillNotice } from "@zoonk/core/brands/billing/bill-notices";
import { formatPrice } from "@zoonk/utils/currency";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type OwnersEmail, sendToOwners } from "./owners-email";

function formatDay(value: string, locale: string): string {
  return new Intl.DateTimeFormat(getFormattingLocale(locale), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}

async function writeNotice(notice: OwedBillNotice): Promise<OwnersEmail> {
  const { company, kind, locale } = notice;
  const t = await getExtracted({ locale });

  const limit = formatPrice(notice.limitCents ?? 0, "usd", locale);
  const total = formatPrice(notice.totalCents, "usd", locale);

  const open = t({
    description: "Button in an email to a company's owners. Opens the company's bill.",
    message: "Open billing",
  });

  const text: Record<OwedBillNotice["kind"], Omit<OwnersEmail, "open">> = {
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

export async function sendBillNotice(notice: OwedBillNotice): Promise<"refused" | "sent"> {
  const words = await writeNotice(notice);
  return sendToOwners({ owners: notice.owners, url: notice.billingUrl, words });
}
