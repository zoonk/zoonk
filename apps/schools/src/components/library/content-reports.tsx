"use client";

import { reportContentAction } from "@/lib/content-actions";
import {
  type ContentFeedbackAdapters,
  ContentFeedbackProvider,
} from "@zoonk/learn/feedback/content-feedback-provider";
import { useMemo } from "react";

/** Around a menu with a report in it: says what's wrong with what we wrote for this official item. */
export function ContentReports({
  children,
  classSubjectId,
  itemId,
}: {
  children: React.ReactNode;
  classSubjectId: string;
  itemId: string;
}) {
  const adapters = useMemo(
    (): ContentFeedbackAdapters => ({
      // Everyone here has an account, whose email the action reads itself, so the form asks for none.
      getViewerEmail: () => Promise.resolve(""),
      platform: "web",
      sendMessage: ({ message }) => reportContentAction({ classSubjectId, itemId, message }),
    }),
    [classSubjectId, itemId],
  );

  return <ContentFeedbackProvider adapters={adapters}>{children}</ContentFeedbackProvider>;
}
