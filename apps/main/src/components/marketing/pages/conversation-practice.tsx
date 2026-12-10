import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { CallScene, LanguageDayScene, SlipAndRule } from "../scenes/language-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getConversationPracticePage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <CallScene />,
    beats: [
      {
        art: <SlipAndRule />,
        body: t(
          "After the call you see what you said well and the words to practice saying, with your slips marked.",
        ),
        headline: t("Hear what to work on."),
      },
      {
        art: <LanguageDayScene />,
        body: t(
          "The situations come from why you're learning, so you practice the conversations you'll have.",
        ),
        headline: t("Calls that follow your plan."),
      },
    ],
    description: t(
      "Talk out loud with a character in the situation you'll face, with goals for the call, phrases to use and help mid-sentence. Part of every Zoonk language plan. Start free.",
    ),
    example: goals["language-learning"],
    questions: [
      {
        answer: t("Any language your plan teaches."),
        id: "languages",
        question: t("Which languages can I practice?"),
      },
      {
        answer: t("Yes. You can type in any conversation."),
        id: "type",
        question: t("Can I type instead of speaking?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "spaced-review", "certificates"],
    title: t("Conversation practice out loud, before the real one | Zoonk"),
  };
}
