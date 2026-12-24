"use client";

import { askZoonkAction } from "@/lib/help-actions";
import {
  type ContentFeedbackAdapters,
  ContentFeedbackProvider,
} from "@zoonk/learn/feedback/content-feedback-provider";
import { FeedbackForm } from "@zoonk/learn/feedback/feedback-form";
import { useMemo } from "react";

/** What someone writes to our team, who answer by email. */
export function HelpForm({ email, schoolId }: { email: string; schoolId: string | null }) {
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
      <FeedbackForm context={{ screen: "schoolHelp" }} defaultEmail={email} topics />
    </ContentFeedbackProvider>
  );
}
