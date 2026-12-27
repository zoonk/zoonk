import { Disclosure } from "@zoonk/ui/components/disclosure";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { type ReactNode } from "react";

/** A page's questions: the heading beside them, with `help` under it, each a `Disclosure`. */
export function SiteQuestions({
  children,
  help,
  id,
  title,
}: {
  children: ReactNode;
  help?: ReactNode;
  id: string;
  title: ReactNode;
}) {
  return (
    <Field aria-labelledby={id} tone="paper">
      <div className="st-wrap st-room st-faq">
        <div>
          <Headline id={id} size="small">
            {title}
          </Headline>
          {help && <p className="st-note st-faq-help">{help}</p>}
        </div>
        <div className="st-qs">{children}</div>
      </div>
    </Field>
  );
}

/** Questions whose answers are plain words, the first one open, which search engines get too. */
export function SiteAnswers({
  items,
  title,
}: {
  items: readonly {
    answer: string;
    /** Where to go from this answer, under it. */
    link?: { href: string; label: string };
    question: string;
  }[];
  title: string;
}) {
  return (
    <>
      <JsonLd items={[faqJsonLd(items)]} />
      <SiteQuestions id="questions-title" title={title}>
        {items.map(({ answer, link, question }, index) => (
          <Disclosure key={question} open={index === 0} summary={question}>
            <p>{answer}</p>
            {link && (
              <a className="st-more" href={link.href}>
                {link.label}
              </a>
            )}
          </Disclosure>
        ))}
      </SiteQuestions>
    </>
  );
}
