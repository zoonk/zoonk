import { withOrigin } from "@/lib/public/public-hrefs";
import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";

export const TODAY_PATH = "/today";

/** Today asks one question at a time: from there it can be skipped, and both answers return to Today. */
export function getTodayQuestionHref(question: ProfileQuestionView["id"]): string {
  return withOrigin(`/settings/about-you/${question}`, TODAY_PATH);
}
