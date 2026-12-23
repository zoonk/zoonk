import { Disclosure } from "@zoonk/ui/components/disclosure";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { SiteQuestions } from "@zoonk/ui/components/site-questions";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";

export type Question = {
  answer: string;
  /** What the answer shows under its words. */
  more?: ReactNode;
  open?: boolean;
  question: string;
};

export function Questions({
  help,
  items,
  title,
}: {
  help?: ReactNode;
  items: readonly Question[];
  title?: string;
}) {
  const t = useExtracted();

  return (
    <>
      <JsonLd items={[faqJsonLd(items)]} />
      <SiteQuestions
        help={help}
        id="questions-title"
        title={
          title ??
          t({
            description:
              "[faq-heading] The heading over a public page's frequently asked questions.",
            id: "publicQuestionsTitle",
            message: "Questions",
          })
        }
      >
        {items.map(({ answer, more, open, question }, index) => (
          <Disclosure key={question} open={open ?? index === 0} summary={question}>
            <p>{answer}</p>
            {more}
          </Disclosure>
        ))}
      </SiteQuestions>
    </>
  );
}
