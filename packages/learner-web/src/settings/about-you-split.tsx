"use client";

import { type MemoryView } from "@zoonk/core/memory/memory-contract";
import { type ProfileQuestionsView } from "@zoonk/core/profile/questions/profile-question-contract";
import { type SayingView } from "@zoonk/core/profile/sayings/saying-contract";
import {
  LIST_DETAIL_GRID_CLASS,
  SIDE_DETAIL_PANE_CLASS,
} from "@zoonk/learn/_components/side-detail";
import { isFocusLost } from "@zoonk/learn/_utils/is-focus-lost";
import { useSideColumn } from "@zoonk/learn/_utils/use-side-column";
import { AboutYouScreen } from "@zoonk/learn/profile-questions/about-you-screen";
import { cn } from "@zoonk/ui/lib/utils";
import { useSelectedLayoutSegment } from "next/navigation";
import { createContext, use, useCallback, useLayoutEffect, useRef } from "react";
import {
  deleteMemoryFactAction,
  setMemoryEnabledAction,
  undoMemoryChangesAction,
  updateMemoryFactAction,
} from "./memory-actions";
import { addSayingAction, editSayingAction, removeSayingAction } from "./saying-actions";

const ACTIONS: React.ComponentProps<typeof AboutYouScreen>["actions"] = {
  addSaying: addSayingAction,
  deleteFact: deleteMemoryFactAction,
  editSaying: editSayingAction,
  removeSaying: removeSayingAction,
  setEnabled: setMemoryEnabledAction,
  undo: undoMemoryChangesAction,
  updateFact: updateMemoryFactAction,
};

/** Tells the tab which question its detail shows now, and hears back whether it replaced another. */
const ShowQuestionContext = createContext<(question: string | null) => boolean>(() => false);

/**
 * Save leaves with the question it saved, so the one that takes its place beside the list takes
 * focus on its title. A question nobody can see is the list alone: nothing has taken a place.
 */
export function useFocusQuestionThatReplaced(question: string) {
  const show = use(ShowQuestionContext);

  useLayoutEffect(() => {
    const title = document.querySelector<HTMLElement>(
      '[data-slot="settings-detail"] [data-slot="page-title"]',
    );

    const replaced = show(title?.checkVisibility() ? question : null);

    if (replaced && isFocusLost(document.activeElement)) {
      title?.focus({ preventScroll: true });
    }
  }, [question, show]);
}

const LIST_WHILE_PICKED_CLASS = "hidden xl:in-data-signed-in:contents";

/**
 * The questions are a list, and where a detail has a pane (`LIST_DETAIL_GRID_CLASS`) the open one
 * is beside it. Anywhere else the list is the page and a picked question takes its place.
 */
export function AboutYouSplit({
  children,
  list,
}: {
  /** A picked question, or the one a wide screen opens before a pick. */
  children: React.ReactNode;
  list: React.ReactNode;
}) {
  const picked = useSelectedLayoutSegment() !== null;
  const shown = useRef<string | null>(null);

  const show = useCallback((question: string | null) => {
    const replaced = shown.current !== null && question !== null && shown.current !== question;
    shown.current = question;
    return replaced;
  }, []);

  return (
    <ShowQuestionContext value={show}>
      <div className={cn("contents", LIST_DETAIL_GRID_CLASS)}>
        <div className={picked ? LIST_WHILE_PICKED_CLASS : "contents"}>{list}</div>

        <div
          className={cn(picked ? "contents" : "hidden", SIDE_DETAIL_PANE_CLASS)}
          data-slot="settings-detail"
        >
          {children}
        </div>
      </div>
    </ShowQuestionContext>
  );
}

/** The list, with the question open beside it marked as the current one. */
export function AboutYouCurrentScreen({
  fallback,
  memory,
  sayings,
  view,
}: {
  /** The question a wide screen opens before a pick. */
  fallback: string | null;
  memory: MemoryView;
  sayings: SayingView[];
  view: ProfileQuestionsView;
}) {
  const picked = useSelectedLayoutSegment();
  const beside = useSideColumn();

  return (
    <AboutYouScreen
      actions={ACTIONS}
      current={picked ?? (beside ? fallback : null)}
      memory={memory}
      sayings={sayings}
      view={view}
    />
  );
}
