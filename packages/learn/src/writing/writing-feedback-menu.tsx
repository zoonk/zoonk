"use client";

import { useExtracted } from "next-intl";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";

export function WritingFeedbackMenu({
  children,
  itemId,
  screen,
}: {
  children?: React.ReactNode;
  itemId: string;
  screen:
    | "mock-question"
    | "mock-result"
    | "writing-answer"
    | "writing-question"
    | "writing-result";
}) {
  const t = useExtracted();

  return (
    <ContentFeedbackMenu
      label={t("Question options")}
      screen={screen}
      target={{ contentId: itemId, contentKind: "item" }}
    >
      {children}
    </ContentFeedbackMenu>
  );
}
