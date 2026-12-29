"use client";

import { type LessonScreenSuggestion } from "@zoonk/core/lesson-questions/contract";
import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { createContext, use } from "react";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type LessonQuestionNavigation } from "./lesson-question-navigation";
import { type OfferedSuggestion } from "./lesson-question-state";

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

export const TutorBuddyContext = createContext<TutorBuddy | null>(null);

export function useTutorBuddy(): TutorBuddy | null {
  return use(TutorBuddyContext);
}
