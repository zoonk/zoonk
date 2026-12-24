"use client";

import { type FeedbackTarget } from "@zoonk/core/feedback/contract";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { FlagIcon, MessageSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useContentFeedback } from "./feedback-context";

/** Place it inside a `DropdownMenuContent`. */
export function ReportProblemItem({ screen, target }: { screen: string; target?: FeedbackTarget }) {
  const t = useExtracted("feedback");
  const feedback = useContentFeedback();

  if (!feedback) {
    return null;
  }

  return (
    <DropdownMenuItem
      aria-haspopup="dialog"
      onClick={() => feedback.openFeedbackForm({ context: { ...target, screen }, isReport: true })}
    >
      <FlagIcon aria-hidden="true" />
      {t("Report a problem")}
    </DropdownMenuItem>
  );
}

export function SendFeedbackItem({
  label,
  screen,
}: {
  /** What it's called where people come to it for help, more than to share an idea. */
  label?: string;
  screen: string;
}) {
  const t = useExtracted("feedback");
  const feedback = useContentFeedback();

  if (!feedback) {
    return null;
  }

  return (
    <DropdownMenuItem
      aria-haspopup="dialog"
      onClick={() => feedback.openFeedbackForm({ context: { screen }, isReport: false })}
    >
      <MessageSquareIcon aria-hidden="true" />
      {label ?? t("Send feedback")}
    </DropdownMenuItem>
  );
}
