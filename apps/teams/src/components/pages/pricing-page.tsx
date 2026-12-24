import { Prices } from "@/components/prices";
import { Questions } from "@/components/questions";
import { SitePage } from "@/components/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function getPricingMetadata(currency: BillCurrency): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return getPageMetadata({
    description: t({
      description: "The teams' prices page in search results. {person} is a price, such as $5.",
      message:
        "{person} a month for each person, plus the AI you use, at a price you see first. Every Zoonk course and mandatory course included. By yourself, you pay nothing.",
      values: { person: formatPrice(TEAM_PRICES[currency].person, currency, locale) },
    }),
    href: "/pricing",
    title: t("Pricing"),
  });
}

function PriceQuestions({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { call, chat, lesson, person } = TEAM_PRICES[currency];
  const price = (cents: number) => formatPrice(cents, currency, locale);

  const items = [
    {
      answer: t({
        description: "Answers “Who counts as a person?”",
        message:
          "Everyone you add, from the day you add them to the day you take them out. By yourself, you pay nothing.",
      }),
      question: t({
        description: "A company asking which people it pays for.",
        message: "Who counts as a person?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “How much is the AI?” {lesson}, {call} and {chat} are prices, such as $0.60.",
        message:
          "A lesson that’s already written costs nothing. A new one is about {lesson}, once, however many people take it. A 4-minute practice call is about {call} and a chat about {chat}.",
        values: { call: price(call), chat: price(chat), lesson: price(lesson) },
      }),
      question: t({
        description: "A company asking about the AI on its bill.",
        message: "How much is the AI?",
      }),
    },
    {
      answer: t({
        description: "Answers “Can we turn practice off?”",
        message:
          "Yes: calls, chats or both, any day. They’re on when you start, with the price beside each switch.",
      }),
      question: t({
        description: "A company asking whether it can do without practice calls and chats.",
        message: "Can we turn practice off?",
      }),
    },
    {
      answer: t({
        description: "Answers “Can the AI bill run away?”",
        message:
          "Set a monthly limit, any amount. Only practice with a date, or something already started, can go past it.",
      }),
      question: t({
        description: "A company worried that the AI could cost far more than it expects.",
        message: "Can the AI bill run away?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “Are Zoonk’s courses extra?” {person} is the price of each person, such as $5.",
        message:
          "No. They’re included in the {person}. You choose who can use them: everyone, some teams or nobody.",
        values: { person: price(person) },
      }),
      question: t({
        description: "A company asking whether it pays more for the courses Zoonk already has.",
        message: "Are Zoonk’s courses extra?",
      }),
    },
    {
      answer: t({
        description: "Answers “What do I get by myself?”",
        message:
          "Every mandatory course to read, one new course written for you, and one practice. When you bring in a second person, you add a card and everything opens.",
      }),
      question: t({
        description:
          "Someone asking what they can use before adding anybody else, while it costs nothing.",
        message: "What do I get by myself?",
      }),
    },
    {
      answer: t({
        description: "Answers “We’re a big company. Can we sign a contract?”",
        message:
          "Yes. Talk to us. We agree on a price for the year, and you pay by invoice or bank transfer, with no card.",
      }),
      question: t({
        description: "A large company asking whether it can pay without a card.",
        message: "We’re a big company. Can we sign a contract?",
      }),
    },
    {
      answer: t({
        description: "Answers “Do we keep our records if we leave?”",
        message:
          "Yes. Download them any day: your courses, and who finished what and when. After you close your company here, you can still read and download all of it, at no cost, until you delete it.",
      }),
      question: t({
        description:
          "A company asking what happens to its courses and training records after it stops using us.",
        message: "Do we keep our records if we leave?",
      }),
    },
  ];

  return <Questions items={items} />;
}

export function PricingPage({ currency }: { currency: BillCurrency }) {
  return (
    <SitePage currency={currency} path="/pricing" tone="peach">
      <Prices currency={currency} first />
      <PriceQuestions currency={currency} />
    </SitePage>
  );
}
