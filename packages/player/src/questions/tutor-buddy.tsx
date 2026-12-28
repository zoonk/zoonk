"use client";

import { type LessonScreenSuggestion } from "@zoonk/core/lesson-questions/contract";
import { useTaskAsideShown } from "@zoonk/learn/_components/task-header";
import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { createContext, use, useMemo, useState } from "react";
import { getLessonFocusTarget } from "../lesson/_utils/lesson-focus";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type LessonQuestionNavigation } from "./lesson-question-navigation";
import { LessonQuestionDrawer } from "./lesson-question-panel";
import { useLessonQuestionController } from "./lesson-question-provider";
import { type OfferedSuggestion } from "./lesson-question-state";
import { isSameDraftContext } from "./lesson-question-state-helpers";

export type TutorBuddy = {
  ask: (question: OfferedSuggestion) => void;
  close: () => void;
  consulted: boolean;
  context: LessonQuestionContext;
  docked: boolean;
  drawerOpen: boolean;
  identity: TutorIdentity;
  navigation: LessonQuestionNavigation;
  /** Fills the composer with the suggestion, for the learner to send. */
  open: (suggestion?: LessonScreenSuggestion) => void;
  /** Opened on this screen, by any of its entries. */
  opened: boolean;
  /** For a button that opens it: a sheet is a dialog; docked beside the lesson, it is none. */
  popup: "dialog" | undefined;
  suggests: boolean;
};

const TutorBuddyContext = createContext<TutorBuddy | null>(null);

export function useTutorBuddy(): TutorBuddy | null {
  return use(TutorBuddyContext);
}

export function TutorBuddyProvider({
  children,
  context,
  identity,
  navigation,
  quote,
  suggests,
  visit,
}: Pick<TutorBuddy, "identity" | "navigation" | "suggests"> & {
  children: React.ReactNode;
  context: LessonQuestionContext | null;
  quote: React.ReactNode;
  visit: string;
}) {
  const controller = useLessonQuestionController();
  const asideShown = useTaskAsideShown();

  const [shown, setShown] = useState({ opened: false, visit });

  if (shown.visit !== visit) {
    setShown({ opened: false, visit });
  }

  const { chooseSuggestion, close, open, state, suggestions } = controller;

  const askAbout = controller.ask;
  const hasConversation = state.questions.length > 0 || state.creating !== null || state.hasMore;
  // A question the limit refuses saves nothing, so the aside keeps its empty state rather than a conversation to go back from.
  const docked = state.isOpen && shown.opened && asideShown && hasConversation;
  const drawerOpen = state.isOpen && shown.opened && !asideShown;
  const consulted = shown.opened || state.questions.length > 0;

  const buddy = useMemo<TutorBuddy | null>(() => {
    if (!context) {
      return null;
    }

    return {
      ask: ({ question, suggestion }) => {
        if (!docked || !isSameDraftContext({ current: state.context, next: context })) {
          setShown({ opened: true, visit });
          open(context, { keepDraft: true });
        }

        void askAbout({ context, question, suggestion });
      },
      close,
      consulted,
      context,
      docked,
      drawerOpen,
      identity,
      navigation,
      open: (suggestion) => {
        setShown({ opened: true, visit });
        open(context, { keepDraft: asideShown });
        const offered = suggestions.find(({ id }) => id === suggestion);

        if (offered) {
          chooseSuggestion({ question: offered.label, suggestion: offered.id });
        }
      },
      opened: shown.opened,
      popup: asideShown ? undefined : "dialog",
      suggests: suggests && state.questions.length === 0,
    };
  }, [
    askAbout,
    asideShown,
    chooseSuggestion,
    close,
    consulted,
    context,
    docked,
    drawerOpen,
    identity,
    navigation,
    open,
    shown.opened,
    state.context,
    state.questions,
    suggestions,
    suggests,
    visit,
  ]);

  return (
    <TutorBuddyContext value={buddy}>
      {children}
      {context && (
        <LessonQuestionDrawer
          finalFocus={() => getLessonFocusTarget() ?? true}
          identity={identity}
          navigation={navigation}
          open={drawerOpen}
          quote={quote}
        />
      )}
    </TutorBuddyContext>
  );
}
