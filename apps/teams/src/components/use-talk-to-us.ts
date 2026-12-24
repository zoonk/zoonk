"use client";

import { useContentFeedback } from "@zoonk/learn/feedback/feedback-context";
import { useExtracted } from "next-intl";

/** Writes to us from the page somebody is on, with a person of ours answering by email. Its label and its press. */
export function useTalkToUs(screen: string): { label: string; onClick: () => void } {
  const t = useExtracted();
  const feedback = useContentFeedback();

  return {
    label: t({
      description: "A link that opens an email to us, for a company with a question.",
      message: "Talk to us",
    }),
    onClick: () => feedback?.openFeedbackForm({ context: { screen }, isReport: false }),
  };
}
