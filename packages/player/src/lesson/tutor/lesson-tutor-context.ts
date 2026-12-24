import { type LessonTutorSuggestion } from "@zoonk/core/lesson-questions/contract";
import { type LearnBuddy } from "@zoonk/learn/conversation/tutor-identity";
import { type LessonQuestionConnection } from "../../questions/lesson-question-api";
import { type LessonQuestionNavigation } from "../../questions/lesson-question-navigation";

export type LessonTutorConfig = {
  /** Private questions in the lesson's language. Only narrow goals offer to explain why. */
  prompts?: { walkThrough: string; why?: string };
  buddy: LearnBuddy | null;
  canAsk: boolean;
  /** Plain help with a question mark, and no buddy. */
  isHelp?: boolean;
  connection: LessonQuestionConnection;
  navigation: LessonQuestionNavigation;
  suggestions?: readonly LessonTutorSuggestion[];
  /**
   * An example tutor answers only its `suggestions`, so it offers them on every screen, not only
   * on a reading or after a miss, and offers no other question.
   */
  suggestionsOnly?: boolean;
};
