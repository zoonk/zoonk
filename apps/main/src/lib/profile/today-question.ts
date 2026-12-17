import { withOrigin } from "@/lib/public/public-hrefs";
import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";

export const TODAY_PATH = "/today";

export function getTodayQuestionHref(question: ProfileQuestionView["id"]): string {
  return withOrigin(`/settings/about-you/${question}`, TODAY_PATH);
}
