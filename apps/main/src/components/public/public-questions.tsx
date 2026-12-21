import { Field, Headline } from "@/components/marketing/poster-field";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { renderHelpLink } from "./public-disclosure";

/**
 * Every public page's questions: the heading and where to ask the rest beside the questions, each a
 * native `<details>`.
 */
export async function PublicQuestions({ children, id }: { children: ReactNode; id: string }) {
  const t = await getExtracted();

  return (
    <Field aria-labelledby={id} tone="paper">
      <div className="st-wrap st-room st-faq">
        <div>
          <Headline id={id} size="small">
            {t({
              description:
                "[faq-heading] The heading over a public page's frequently asked questions.",
              id: "publicQuestionsTitle",
              message: "Questions",
            })}
          </Headline>
          <p className="st-note st-faq-help">
            {t.rich("Still have questions? <link>Ask us</link>.", { link: renderHelpLink })}
          </p>
        </div>
        <div className="st-qs">{children}</div>
      </div>
    </Field>
  );
}
