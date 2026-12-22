import { TODAY_PATH, withOrigin } from "@/lib/lessons/lesson-origin";
import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";

export function getTodayQuestionHref(question: ProfileQuestionView["id"]): string {
  return withOrigin(`/settings/about-you/${question}`, TODAY_PATH);
}
