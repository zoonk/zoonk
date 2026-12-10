import { getExtracted } from "next-intl/server";
import { type MarketingQuestion } from "../marketing-page";

export async function getAiLessonsQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted("marketing");

  return {
    answer: t(
      "Lessons are made with the latest AI models and pass automatic checks before they reach you. Then another AI model reviews them and fixes the mistakes it finds. AI can still make mistakes. See one? Tell us from the lesson and we'll look into it.",
    ),
    id: "ai-lessons",
    question: t("Can I trust lessons made by AI?"),
  };
}

/** The one way every page answers what's free: no amounts, which change; the prices page has them. */
export async function getFreeQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted("marketing");

  return {
    answer: t("You can start free, no account needed. Some features come with a subscription."),
    id: "free",
    pricing: true,
    question: t("Is it free?"),
  };
}
