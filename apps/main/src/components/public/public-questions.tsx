import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { renderHelpLink } from "./public-disclosure";
import "./public-questions.css";

/**
 * Every public page's questions: the heading and where to ask the rest on five columns, the
 * questions beside it on six, each a native `<details>` drawn as the design's row.
 */
export async function PublicQuestions({ children, id }: { children: ReactNode; id: string }) {
  const t = await getExtracted();

  return (
    <section aria-labelledby={id} className="st-sec st-faq st-wrap st-grid">
      <h2 className="st-h2 st-trim" id={id}>
        {t({
          description: "[faq-heading] The heading over a public page's frequently asked questions.",
          id: "publicQuestionsTitle",
          message: "Questions",
        })}
      </h2>
      <p className="st-note st-faq-help">
        {t.rich("Still have questions? <link>Ask us</link>.", { link: renderHelpLink })}
      </p>
      <div className="st-qs">{children}</div>
    </section>
  );
}
