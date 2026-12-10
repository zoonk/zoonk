import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ChallengeLost, ChallengeScene } from "../scenes/challenge-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getChallengesPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ChallengeScene fight="short" />,
    beats: [
      {
        art: <ChallengeScene fight="part" />,
        body: t(
          "When you finish a part of your plan, the challenge is up to ten questions on all of it. Get seven in ten right to win.",
        ),
        headline: t("A bigger one at the end of each part."),
      },
      {
        art: <ChallengeLost />,
        body: t("A win pays a prize. A loss keeps every point you earned, and you can try again."),
        headline: t("Lose, and keep what you earned."),
      },
    ],
    description: t(
      "Every Zoonk plan has challenges along the way: five questions against a rival, four to win, and in most plans up to ten at the end of each part. Lose, and try again. Start free.",
    ),
    example: goals["learn-anything"],
    questions: [
      {
        answer: t("About every nine lessons, and a bigger one when a part of your plan ends."),
        id: "how-often",
        question: t("How often is there a challenge?"),
      },
      {
        answer: t("Someone who'd like you to lose. You'll meet them in your first challenge."),
        id: "rival",
        question: t("Who is the rival?"),
      },
      freeQuestion,
    ],
    related: ["spaced-review", "certificates", "study-plan"],
    title: t("Challenges: find out if you learned it | Zoonk"),
  };
}
