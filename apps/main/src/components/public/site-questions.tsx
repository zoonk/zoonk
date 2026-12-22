import { Field, Headline } from "@/components/marketing/poster-field";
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
