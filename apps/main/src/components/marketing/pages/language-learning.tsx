import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewTimeline } from "../scenes/day-scenes";
import { CallScene, LanguageDayScene, SlipAndRule } from "../scenes/language-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getLanguageLearningPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();

  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <LanguageDayScene />,
    beats: [
      {
        art: <CallScene />,
        body: t(
          "Talk out loud with a character who plays the landlord, the interviewer or the waiter. You see what the call is for and phrases you can use, and you can ask for help mid-sentence.",
        ),
        feature: "conversation-practice",
        headline: t("Practice the conversation before you have it."),
      },
      {
        art: <SlipAndRule />,
        body: t(
          "Type or say a sentence and we mark the exact word. When the same slip keeps coming back, we show you its rule and give you practice on it.",
        ),
        feature: "mistake-review",
        headline: t("See the slip, and the rule behind it."),
      },
      {
        art: <ReviewTimeline />,
        body: t(
          "Get one right and it returns in days, then weeks, then months. Miss it and it's back sooner.",
        ),
        feature: "spaced-review",
        headline: t("Words come back right before you'd forget them."),
      },
    ],
    description: t(
      "Tell Zoonk why you're learning a language. It builds a plan around the situations you'll be in, with conversation practice out loud, pronunciation and reviews timed before you forget. Start free.",
    ),
    example: goals["language-learning"],
    questions: [
      {
        answer: t(
          "No. You can type in any conversation, and you choose what your plan practices: listening, speaking, writing and new words.",
        ),
        id: "out-loud",
        question: t("Do I have to speak out loud?"),
      },
      {
        answer: t(
          "No. A short test at the start finds your level, and you can test out of any part of your plan you already know.",
        ),
        id: "level",
        question: t("I'm not a beginner. Do I start from zero?"),
      },
      {
        answer: t(
          "Choose a country, and your practice calls and the answers to your questions follow how people speak there. Serbian can be read in Cyrillic or Latin letters.",
        ),
        id: "variety",
        question: t("Which Spanish, English or Portuguese will I learn?"),
      },
      freeQuestion,
    ],
    related: [
      "conversation-practice",
      "skip-what-you-know",
      "mistake-review",
      "spaced-review",
      "short-lessons",
      "study-plan",
      "certificates",
      "study-reminders",
      "personal-tutor",
    ],
    title: t("Language learning for real conversations | Zoonk"),
  };
}
