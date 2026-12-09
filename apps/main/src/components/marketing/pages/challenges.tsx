import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ChallengeLost, ChallengeScene } from "../scenes/challenge-scenes";
import { ReviewTimeline } from "../scenes/day-scenes";

export async function getChallengesPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ChallengeScene fight="short" />,
    beats: [
      {
        art: <ChallengeScene fight="part" />,
        body: t(
          "When you finish a part of your plan, the challenge is ten questions on all of it. Get seven right to win.",
        ),
        fix: t("A bigger one at the end of each part."),
        pain: t("One quiz doesn't tell me I know the whole chapter."),
      },
      {
        art: <ChallengeLost />,
        body: t("A win pays a prize. A loss keeps every point you earned, and you can try again."),
        fix: t("Lose, and keep what you earned."),
        pain: t("If I lose, it was all for nothing."),
      },
      {
        art: (
          <ReviewTimeline
            items={[
              { meaning: t("Light acts like both"), word: t("Wave or particle") },
              { meaning: t("Position and speed, never both exactly"), word: t("Uncertainty") },
            ]}
          />
        ),
        body: t("What you learned comes back a little before you'd forget it."),
        fix: t("And it keeps coming back after you win."),
        link: { label: t("How spaced review works"), slug: "spaced-review" },
        pain: t("I win, then forget it a month later."),
      },
    ],
    description: t(
      "Every Zoonk plan has challenges along the way: five questions against a rival, four to win, and ten at the end of each part of your plan. Lose, and try again. Start free.",
    ),
    example: goals["learn-anything"],
    lead: t(
      "Every few topics, five questions against a rival: get four right to win. At the end of each part of your plan, the challenge grows to ten, seven to win.",
    ),
    pain: t("I study all week and can't tell if it stuck."),
    promise: t("Challenges along the way, against a rival."),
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
      {
        answer: t("You keep the points you earned, and you can try again."),
        id: "lose",
        question: t("What if I lose?"),
      },
      {
        answer: t(
          "Yes, the same challenges, on what you studied. Once your speaking reaches A2, a subscription adds a conversation when you finish a topic.",
        ),
        id: "language",
        pricing: true,
        question: t("Do language plans have challenges?"),
      },
      {
        answer: t("Yes. They're part of every plan."),
        id: "free",
        question: t("Are challenges free?"),
      },
    ],
    siblings: {
      slugs: ["learn-anything", "language-learning", "spaced-review", "certificates", "study-plan"],
      title: t("What challenges work with"),
    },
    title: t("Challenges: find out if you learned it | Zoonk"),
  };
}
