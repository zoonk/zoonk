import { getExtracted } from "next-intl/server";

/** `more` ends the answer with the way to the app or to the prices; no amount is ever written. */
export type MarketingQuestion = {
  answer: string;
  id: string;
  more?: "download" | "pricing";
  question: string;
};

export async function getMockScoreQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted("marketing");

  return {
    answer: t(
      "No. It shows how you did on the mock exam. Depending on the exam, you’ll see how many you got right, the points you earned or an estimated range.",
    ),
    id: "score",
    question: t("Is my mock exam score official?"),
  };
}

export async function getAiLessonsQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted("marketing");

  return {
    answer: t(
      "Lessons are made with the latest AI models and pass automatic checks before they reach you. Then another AI model reviews them and fixes the mistakes it finds. AI can still make mistakes. See one? Tell us from the lesson and we’ll look into it.",
    ),
    id: "ai-lessons",
    question: t("Can I trust lessons made by AI?"),
  };
}

export async function getListeningQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted("marketing");

  return {
    answer: t(
      "It listens on your device while you play and shows what it heard. Nothing is recorded.",
    ),
    id: "listening",
    question: t("How does it know what I’m playing?"),
  };
}

/** The one way every page answers what's free: no amounts, which change; the prices page has them. */
export async function getFreeQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted("marketing");

  return {
    answer: t("You can start free, no account needed. Some features come with a subscription."),
    id: "free",
    more: "pricing",
    question: t("Is it free?"),
  };
}

/** A visitor who already pays for a course or an app doesn't have to choose. */
export async function getSwitchQuestion(): Promise<MarketingQuestion> {
  const t = await getExtracted("marketing");

  return {
    answer: t(
      "No. A video course or a question bank can stay. Zoonk tells you what to do next, has you practice it and brings back what you got wrong.",
    ),
    id: "switch",
    question: t("Do I have to drop my course or app?"),
  };
}

export async function getHomeQuestions(): Promise<MarketingQuestion[]> {
  return Promise.all([getSwitchQuestion(), getAiLessonsQuestion(), getFreeQuestion()]);
}
