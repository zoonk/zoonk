"use client";

import { askZoonkAction } from "@/lib/help-actions";
import { helpDraft } from "@/lib/typed-drafts";
import {
  type ContentFeedbackAdapters,
  ContentFeedbackProvider,
} from "@zoonk/learn/feedback/content-feedback-provider";
import { FeedbackForm } from "@zoonk/learn/feedback/feedback-form";
import { useEffect, useMemo, useState } from "react";
import { AccountRows } from "./account-rows";

/** What someone writes to our team, who answer by email. */
export function HelpForm({
  accountUrl,
  email,
  schoolId,
}: {
  accountUrl: string;
  email: string;
  schoolId: string | null;
}) {
  const [draft, setDraft] = useState(helpDraft.read);

  useEffect(() => helpDraft.listen(setDraft), []);

  const adapters = useMemo(
    (): ContentFeedbackAdapters => ({
      getViewerEmail: () => Promise.resolve(email),
      platform: "web",
      sendMessage: ({ context, message }) =>
        askZoonkAction({ message, schoolId, topic: context?.topic }),
    }),
    [email, schoolId],
  );

  return (
    <ContentFeedbackProvider adapters={adapters}>
      <FeedbackForm
        context={{ screen: "schoolHelp" }}
        defaultEmail={email}
        defaultMessage={draft}
        key={draft}
        onSent={helpDraft.drop}
        topics
      >
        <AccountRows accountUrl={accountUrl} />
      </FeedbackForm>
    </ContentFeedbackProvider>
  );
}
