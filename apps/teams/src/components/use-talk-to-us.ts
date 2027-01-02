"use client";

import { useContentFeedback } from "@zoonk/learn/feedback/feedback-context";
import { useExtracted } from "next-intl";

export function useTalkToUs(screen: string): { label: string; onClick: () => void } {
  const t = useExtracted();
  const feedback = useContentFeedback();

  const label = t({
    description: "[talk-link] A link that opens an email to us, for a company with a question.",
    message: "Talk to us",
  });

  return {
    label,
    onClick: () =>
      feedback?.openFeedbackForm({ context: { screen }, isReport: false, title: label }),
  };
}
