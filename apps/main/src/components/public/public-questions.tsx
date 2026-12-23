import { SiteQuestions } from "@zoonk/ui/components/site-questions";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { renderHelpLink } from "./help-link";

/** Every public page's questions, with where to ask the rest beside them. */
export async function PublicQuestions({ children, id }: { children: ReactNode; id: string }) {
  const t = await getExtracted();

  return (
    <SiteQuestions
      help={t.rich("Still have questions? <link>Ask us</link>.", { link: renderHelpLink })}
      id={id}
      title={t({
        description: "[faq-heading] The heading over a public page's frequently asked questions.",
        id: "publicQuestionsTitle",
        message: "Questions",
      })}
    >
      {children}
    </SiteQuestions>
  );
}
