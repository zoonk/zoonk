import { TODAY_PATH, withOrigin } from "@/lib/public/public-hrefs";
import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";

export function getTodayQuestionHref(question: ProfileQuestionView["id"]): string {
  return withOrigin(`/settings/about-you/${question}`, TODAY_PATH);
}
