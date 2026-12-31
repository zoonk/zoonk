"use client";

import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { createContext, use } from "react";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type LessonQuestionNavigation } from "./lesson-question-navigation";
import { type OfferedSuggestion } from "./lesson-question-state";

export type TutorBuddy = {
  ask: (question: OfferedSuggestion) => void;
  close: () => void;
  /** Opened on this screen by any of its entries, or already asked about it. */
  consulted: boolean;
  context: LessonQuestionContext;
  docked: boolean;
  drawerOpen: boolean;
  identity: TutorIdentity;
  navigation: LessonQuestionNavigation;
  open: () => void;
  suggests: boolean;
};

export const TutorBuddyContext = createContext<TutorBuddy | null>(null);

export function useTutorBuddy(): TutorBuddy | null {
  return use(TutorBuddyContext);
}
