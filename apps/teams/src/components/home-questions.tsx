import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { Questions } from "./questions";

export function HomeQuestions({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const price = (cents: number) => formatPrice(cents, currency, locale);

  const items = [
    {
      answer: t({
        description: "Answers “Can I trust a course written by AI?”",
        message:
          "Open any lesson before you give it. A second AI checks every lesson we write, your people can say “this isn’t how we do it”, and you can change every word of your own courses.",
      }),
      question: t({
        description: "A company asking whether it can rely on courses made by AI.",
        message: "Can I trust a course written by AI?",
      }),
    },
    {
      answer: t({
        description: "Answers “Who checks the mandatory courses?”",
        message:
          "You can. Each one lists what the law asks, the lesson that covers it and a link to the law. It isn’t legal advice.",
      }),
      question: t({
        description: "A company asking who makes sure the training a law asks for is right.",
        message: "Who checks the mandatory courses?",
      }),
    },
    {
      answer: t({
        description: "Answers “Do I need my own ChatGPT or Claude?”",
        message:
          "No. Type what your team needs here and we write it. If your company already uses one, connect it and ask from there.",
      }),
      question: t({
        description: "A company asking whether it has to bring its own AI.",
        message: "Do I need my own ChatGPT or Claude?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “How much are new lessons and practice?” {lesson} and {call} are prices, such as $0.60.",
        message:
          "Nothing for a lesson that’s already written. About {lesson} for a new one, once, and about {call} for a 4-minute practice call. You can turn calls off or set a monthly limit.",
        values: {
          call: price(TEAM_PRICES[currency].call),
          lesson: price(TEAM_PRICES[currency].lesson),
        },
      }),
      question: t({
        description: "A company asking about what it pays for besides each person.",
        message: "How much are new lessons and practice?",
      }),
    },
    {
      answer: t({
        description: "Answers “We’re hundreds of people. Does it work for us?”",
        message:
          "Yes. Bring people from a spreadsheet and give one course to everybody at once. Talk to us: we agree on a price for the year, and you pay by invoice.",
      }),
      question: t({
        description: "A large company asking whether this is for it.",
        message: "We’re hundreds of people. Does it work for us?",
      }),
    },
  ];

  return <Questions items={items} />;
}
