"use client";

import { getMyEmailAction, reportContentAction } from "@/lib/content-actions";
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
      getViewerEmail: () => getMyEmailAction(),
      platform: "web",
      sendMessage: ({ message }) => reportContentAction({ classSubjectId, itemId, message }),
    }),
    [classSubjectId, itemId],
  );

  return <ContentFeedbackProvider adapters={adapters}>{children}</ContentFeedbackProvider>;
}
