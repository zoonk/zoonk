import { Disclosure } from "@zoonk/ui/components/disclosure";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { SiteQuestions } from "@zoonk/ui/components/site-questions";
import { getExtracted } from "next-intl/server";

export async function Questions({
  items,
}: {
  items: readonly { answer: string; question: string }[];
}) {
  const t = await getExtracted();

  return (
    <>
      <JsonLd items={[faqJsonLd(items)]} />
      <SiteQuestions
        id="questions-title"
        title={t({
          description: "[faq-heading] The heading over a public page's frequently asked questions.",
          id: "publicQuestionsTitle",
          message: "Questions",
        })}
      >
        {items.map(({ answer, question }, index) => (
          <Disclosure key={question} open={index === 0} summary={question}>
            <p>{answer}</p>
          </Disclosure>
        ))}
      </SiteQuestions>
    </>
  );
}
