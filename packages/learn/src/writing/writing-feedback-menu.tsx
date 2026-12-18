"use client";

import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useStepsGoTo } from "../_components/steps-context";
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

/** The screen that holds every part of a written answer's feedback at once, and the menu item to it. */
export function useAllFeedbackName() {
  const t = useExtracted();

  return t({
    description:
      "The screen with every part of a written answer's feedback at once, and the menu item that skips to it.",
    message: "All feedback",
  });
}

/** Skips the rest of a result's walk to the screen that holds all of its feedback. */
export function AllFeedbackItem({ to }: { to: string }) {
  const goTo = useStepsGoTo();
  const name = useAllFeedbackName();

  return (
    <DropdownMenuItem onClick={() => goTo(to)}>
      <ListIcon aria-hidden="true" />
      {name}
    </DropdownMenuItem>
  );
}
