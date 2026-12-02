import { getExtracted } from "next-intl/server";
import { type MarketingQuestion } from "../marketing-page";

/** The question every page that shows lessons answers the same way. */
export async function getAiLessonsQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted();

  return {
    answer: t(
      "Lessons are made with the latest AI models and pass automatic checks before they reach you. Then another AI model reviews them and fixes the mistakes it finds. AI can still make mistakes. See one? Tell us from the lesson and we'll look into it.",
    ),
    id: "ai-lessons",
    question: t("Can I trust lessons made by AI?"),
  };
}
