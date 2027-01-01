import { Prices } from "@/components/site/prices";
import { Questions } from "@/components/site/questions";
import { SitePage } from "@/components/site/site-page";
import { TALK_HREF, TalkField } from "@/components/site/talk-field";
import { getPageMetadata } from "@/lib/page-metadata";
import { getPrices } from "@zoonk/core/schools/billing/get-prices";
import { findPrices } from "@zoonk/core/schools/billing/prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { em } from "@zoonk/ui/components/poster-field";
import { formatPrice } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function getPricingMetadata(visitorCurrency: string): Promise<Metadata> {
  const [t, locale, prices] = await Promise.all([getExtracted(), getAppLocale(), getPrices()]);
  const { currency, school, schoolAndLessons } = findPrices(prices, visitorCurrency);

  return getPageMetadata({
    description: t({
      description: "The schools' prices page in search results.",
      message:
        "{school} a student a month, or {lessons} with lessons and AI included. Try it for 30 days, and stop any month.",
      values: {
        lessons: formatPrice(schoolAndLessons, currency, locale),
        school: formatPrice(school, currency, locale),
      },
    }),
    href: "/pricing",
    title: t("Pricing"),
  });
}

async function PriceQuestions() {
  const t = await getExtracted();

  return (
    <Questions
      items={[
        {
          answer: t({
            description: "Answers “Can we pay without a card?” on the schools' prices page.",
            message:
              "Yes. Tell us how many students you have, and we’ll send you a contract and an invoice to pay by transfer or purchase order.",
          }),
          link: {
            href: TALK_HREF,
            label: t({
              description: "[talk-link] Leads to the form that writes to Zoonk's team.",
              message: "Talk to us",
            }),
          },
          question: t({
            description: "A school that can't use a card asks how it buys.",
            message: "Can we pay without a card?",
          }),
        },
        {
          answer: t({
            description:
              "Answers “Is AI extra?” on the prices page. The two names in quotes are our plans, written as on the page.",
            message:
              "No. The “School and lessons” plan has all of it, with no limits and nothing more to pay. The “School” plan has only the AI that translates messages.",
          }),
          question: t("Is AI extra?"),
        },
        {
          answer: t({
            description: "Answers “Do we pay for teachers and families?” on the prices page.",
            message:
              "No. You pay only for students. Teachers, staff and families have no price, however many they are.",
          }),
          question: t("Do we pay for teachers and families?"),
        },
        {
          answer: t({
            description: "Answers “What does setup cost?” on the prices page.",
            message:
              "Nothing. Bringing in your lists, setting your curriculum and grades, and teaching your team online are part of the price.",
          }),
          question: t("What does setup cost?"),
        },
        {
          answer: t({
            description: "Answers “Do we sign for a year?” on the prices page.",
            message:
              "No. You pay by the month and stop when you like. There’s no smallest number of students either.",
          }),
          question: t("Do we have to sign for a year?"),
        },
        {
          answer: t({
            description: "Answers “Can we try it first?” on the prices page.",
            message: "Yes, for 30 days, with everything and your whole school. No card needed.",
          }),
          question: t("Can we try it first?"),
        },
        {
          answer: t({
            description: "Answers “What if students arrive or leave?” on the prices page.",
            message:
              "They cost nothing until the next month’s bill, which counts who studies with you that day.",
          }),
          question: t("What if students arrive or leave?"),
        },
        {
          answer: t({
            description: "Answers “Can a university use it?” on the prices page.",
            message:
              "Yes, and so can a college. You name your own subjects, there are no grade levels or families to set up, and students log in with a code and a card or with their own email.",
          }),
          question: t("Can a university use it?"),
        },
        {
          answer: t({
            description:
              "Answers “We already have a records system. Can we keep it?” on the prices page.",
            message:
              "Yes. Turn off attendance and grades here, and use the lessons, worksheets and tests. The two systems don’t exchange data yet.",
          }),
          question: t({
            description:
              "A school that already uses other software for its students' records asks this.",
            message: "We already have a records system. Can we keep it?",
          }),
        },
        {
          answer: t({
            description: "Answers “What happens to our data if we leave?” on the prices page.",
            message:
              "You can download everything any day, as files a spreadsheet or a PDF reader opens. After your plan ends you have at least 90 days to take it, and we write to you two weeks before we delete it.",
          }),
          question: t("What happens to our data if we leave?"),
        },
      ]}
    />
  );
}

/** A school that pays by invoice, or wants a price of its own, buys by talking to us. */
async function PriceTalk() {
  const t = await getExtracted();

  return (
    <TalkField
      title={t.rich({
        description:
          "On the prices page, over the form that writes to us: for a school that wants a contract, an invoice or a price of its own. <em> marks the part on its own line.",
        message: "Need a contract? <em>Talk to us.</em>",
        values: { em },
      })}
      who={t({
        description: "A field on the prices page: whose students they are.",
        message: "School, town or network",
      })}
    />
  );
}

export function PricingPage({ currency }: { currency: string }) {
  return (
    <SitePage closing={<PriceTalk />} current="/pricing" tone="peach">
      <Prices first currency={currency} />
      <PriceQuestions />
    </SitePage>
  );
}
