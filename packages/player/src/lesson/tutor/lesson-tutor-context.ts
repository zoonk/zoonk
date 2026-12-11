import { type LessonTutorSuggestion } from "@zoonk/core/lesson-questions/contract";
import { type LearnBuddy } from "@zoonk/learn/conversation/tutor-identity";
import { type LessonQuestionConnection } from "../../questions/lesson-question-api";
import { type LessonQuestionNavigation } from "../../questions/lesson-question-navigation";

export type LessonTutorConfig = {
  /**
   * The learner's goal asks one narrow question and this lesson settles part of it, so its tutor
   * also offers to say why they're studying it, as their own question.
   */
  asksWhy?: boolean;
  buddy: LearnBuddy | null;
  canAsk: boolean;
  connection: LessonQuestionConnection;
  navigation: LessonQuestionNavigation;
  suggestions?: readonly LessonTutorSuggestion[];
  /**
   * Offers its suggestions on every screen, not only on a reading or after a miss: an example
   * tutor answers only those, so a visitor always has one to tap.
   */
  suggestsEverywhere?: boolean;
};
