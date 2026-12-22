import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";
import { TODAY_PATH, withOrigin } from "../lessons/lesson-origin";

export function getTodayQuestionHref(question: ProfileQuestionView["id"]): string {
  return withOrigin(`/settings/about-you/${question}`, TODAY_PATH);
}
