import { useAppLocale } from "@/i18n/use-app-locale";
import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { SiteQuestions } from "@zoonk/ui/components/site-questions";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";

function usePriceQuestions() {
  const t = useExtracted();
  const locale = useAppLocale();
  const estimate = useEstimatedPrice(locale);

  return [
    {
      answer: t({
        description: "Answers “Do I need an AI?” on the companies' prices page.",
        message:
          "No. Add your photos or screenshots, put a ring on what to press and write one line under each. If you already use Claude, ChatGPT, Grok or Muse, it can make the lesson in your product and you approve it.",
      }),
      question: t({
        description:
          "A company asking whether it needs an AI tool of its own to make lessons about its product.",
        message: "Do I need an AI?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “What if I have no pictures?” on the companies' prices page. A phone's camera is enough.",
        message:
          "Film the task once on your phone, up to three minutes. We take the pictures from your video and write a line for each. Every picture is your real product: we never draw one.",
      }),
      question: t({
        description:
          "A company asking how to make lessons when it has no photos or screenshots of its product.",
        message: "What if I have no pictures?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “What does AI cost?” on the companies' prices page. {video}, {material} and {lesson} are estimates that say so, such as “About $0.10”.",
        message:
          "Nothing until you press for it, and the price shows first. A lesson from your video: {video}. From your links, files and pictures: {material}. In a course, each lesson costs the same. A lesson we write for your team or a job: {lesson}. Making lessons yourself or with your own AI costs nothing.",
        values: {
          lesson: estimate(BRAND_PRICES.newLessonAi),
          material: estimate(BRAND_PRICES.draftFromMaterialAi),
          video: estimate(BRAND_PRICES.draftFromRecordingAi),
        },
      }),
      question: t({
        description: "A company asking what it pays for the AI that helps it make lessons.",
        message: "What does AI cost?",
      }),
    },
    {
      answer: t({
        description: "Answers “Can the bill surprise me?” on the companies' prices page.",
        message:
          "Not if you set a monthly limit. When you reach it, your page and its lessons stay open to everyone, and nothing more goes on your bill until the next month starts or you raise the limit.",
      }),
      question: t({
        description: "A company asking whether it can pay more than it expected.",
        message: "Can the bill surprise me?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “Who do I pay for?” on the companies' prices page. {lesson} is a price, such as $0.10. Someone agrees to share when they log in on the company's page.",
        message:
          "People who log in and agree to share their progress with you: {lesson} the first time each one completes a lesson. Everyone else opens your lessons at no cost to you.",
        values: { lesson: formatPrice(BRAND_PRICES.finishedLesson, DEFAULT_CURRENCY, locale) },
      }),
      question: t({
        description: "A company asking which of the people who take its lessons it is charged for.",
        message: "Who do I pay for?",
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
          "Your page and its lessons stay open at its zoonk.app address, and you can export them from your dashboard. You stop seeing who people are, and you subscribe again to change more than one lesson.",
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
