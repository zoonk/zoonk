import { useAppLocale } from "@/i18n/use-app-locale";
import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { SiteQuestions } from "@zoonk/ui/components/site-questions";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";

function usePriceQuestions() {
  const t = useExtracted();
  const locale = useAppLocale();

  return [
    {
      answer: t({
        description:
          "Answers “Can I use my own AI?” on the companies' prices page. {lesson} is a price, such as $0.10.",
        message:
          "Yes. Connect Claude, ChatGPT, Grok or Muse. It can write and change your lessons, update your page and tell you what people struggle with, and you approve every change. Lessons it writes cost nothing to write, and each completed one costs {lesson}, like any other. No AI tool? We write the lessons for you.",
        values: { lesson: formatPrice(BRAND_PRICES.finishedLesson, DEFAULT_CURRENCY, locale) },
      }),
      question: t({
        description:
          "A company asking whether the AI it already uses, such as Claude, can write its lessons and run its page.",
        message: "Can I use my own AI?",
      }),
    },
    {
      answer: t({
        description: "Answers “What is AI usage?” on the companies' prices page.",
        message:
          "The lessons we write for you, their pictures and answers to people’s questions. A lesson is written once and reused, and you can set a monthly limit for all of it.",
      }),
      question: t({
        description: "A company asking about the AI line on its bill.",
        message: "What is AI usage?",
      }),
    },
    {
      answer: t({
        description: "Answers “Can the bill surprise me?” on the companies' prices page.",
        message:
          "Not if you set a monthly limit. When you reach it, nobody is stopped in the middle of a lesson, and new lessons use each person’s own Zoonk plan.",
      }),
      question: t({
        description: "A company asking whether it can pay more than it expected.",
        message: "Can the bill surprise me?",
      }),
    },
    {
      answer: t({
        description: "Answers “What if someone repeats a lesson?” on the companies' prices page.",
        message:
          "You don’t pay again. Each lesson counts once per person, however many times they go back to it.",
      }),
      question: t({
        description: "A company asking whether a lesson done twice is paid for twice.",
        message: "What if someone repeats a lesson?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “Can I use my own domain?” on the companies' prices page. Keep the addresses as they are, as made-up examples.",
        message:
          "Yes, one like learn.yourcompany.com, once you subscribe. Until then your page is at yourcompany.zoonk.app.",
      }),
      question: t({
        description: "A company asking about using its own web address for its page.",
        message: "Can I use my own domain?",
      }),
    },
    {
      answer: t({
        description: "Answers “What happens if I cancel?” on the companies' prices page.",
        message:
          "Your page stays up at its zoonk.app address, where people keep learning on their own Zoonk plan. You can keep using your lessons, and export them from your dashboard.",
      }),
      question: t({
        description: "A company asking what happens to its page after it stops paying.",
        message: "What happens if I cancel?",
      }),
    },
  ];
}

export function PriceQuestions() {
  const t = useExtracted();
  const questions = usePriceQuestions();

  return (
    <>
      <JsonLd items={[faqJsonLd(questions)]} />
      <SiteQuestions
        id="questions-title"
        title={t({
          description: "[faq-heading] The heading over a public page's frequently asked questions.",
          id: "publicQuestionsTitle",
          message: "Questions",
        })}
      >
        {questions.map(({ answer, question }, index) => (
          <Disclosure key={question} open={index === 0} summary={question}>
            <p>{answer}</p>
          </Disclosure>
        ))}
      </SiteQuestions>
    </>
  );
}
