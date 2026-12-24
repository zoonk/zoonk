import { formatPlacePrice } from "@/components/site/place-price";
import { Prices } from "@/components/site/prices";
import { Questions } from "@/components/site/questions";
import { SitePage } from "@/components/site/site-page";
import { getFirstPlace } from "@/lib/first-price-place";
import { getPageMetadata } from "@/lib/page-metadata";
import { PRICES } from "@zoonk/core/schools/billing/prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const { currency, school, schoolAndLessons } = PRICES[getFirstPlace(locale)];

  return getPageMetadata({
    description: t({
      description: "The schools' prices page in search results.",
      message:
        "A teacher pays nothing. A school pays {school} a student a year, or {lessons} with lessons for every student. Pay by card, or by contract and invoice.",
      values: {
        lessons: formatPlacePrice({ amount: schoolAndLessons, currency, locale }),
        school: formatPlacePrice({ amount: school, currency, locale }),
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
              "Yes. Most schools and towns sign a contract. Write to us with how many students you have, and we’ll send you the contract and an invoice to pay by transfer or purchase order. Your school opens without a card.",
          }),
          question: t({
            description: "A school that can't use a card asks how it buys.",
            message: "Can we pay without a card?",
          }),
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
            description: "Answers “Can we try it first?” on the prices page.",
            message: "Yes, for 60 days, with your whole school.",
          }),
          question: t("Can we try it first?"),
        },
        {
          answer: t({
            description: "Answers “What if new students arrive?” on the prices page.",
            message:
              "They cost nothing until the next year. We count students once a year, on a day we agree on.",
          }),
          question: t("What if new students arrive during the year?"),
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
              "You can download everything any day, as files a spreadsheet or a PDF reader opens. After a contract ends you have 90 days to take it, and then we delete it.",
          }),
          question: t("What happens to our data if we leave?"),
        },
      ]}
    />
  );
}

export default function PricingPage() {
  return (
    <SitePage current="/pricing" tone="peach">
      <Prices first />
      <PriceQuestions />
    </SitePage>
  );
}
