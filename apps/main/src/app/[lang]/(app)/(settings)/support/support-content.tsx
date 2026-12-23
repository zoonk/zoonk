import { getSession } from "@zoonk/core/users/get-session";
import { Page } from "@zoonk/learn/_components/page";
import { FeedbackForm, FeedbackFormSkeleton } from "@zoonk/learn/feedback/feedback-form";
import { SectionPageHeader } from "@zoonk/learner-web/components/learn/section-page";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { FollowZoonkRow } from "../_components/follow-us";

/** From `xl` whoever has a session finds the places in the section's aside instead. */
function FollowOnPage() {
  return (
    <div className="contents xl:in-data-signed-in:hidden">
      <FollowZoonkRow />
    </div>
  );
}

async function ContactSupport({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  const email = session && !session.user.isAnonymous ? session.user.email : null;

  return (
    <FeedbackForm context={{ screen: "support" }} defaultEmail={email} topics>
      {children}
    </FeedbackForm>
  );
}

export async function SupportContent() {
  const t = await getExtracted();

  return (
    <Page>
      <SectionPageHeader
        description={t("We answer by email.")}
        title={t({ description: "[support] The help area for contacting Zoonk.", message: "Help" })}
      />

      <Suspense fallback={<FeedbackFormSkeleton topics />}>
        <ContactSupport>
          <FollowOnPage />
        </ContactSupport>
      </Suspense>
    </Page>
  );
}
