import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewTimeline } from "../scenes/day-scenes";
import { CallScene } from "../scenes/language-scenes";
import { CertificateScene, ChallengeScene } from "../scenes/proof-scenes";
import { DoneButUnsure } from "../scenes/real-thing-pains";

export async function getChallengesPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted(), getExampleGoals()]);

  return {
    art: <DoneButUnsure />,
    beats: [
      {
        art: <ChallengeScene />,
        body: t(
          "The questions cover the part you just finished. Get seven of ten right to win. Lose, and you can ask for a rematch.",
        ),
        fix: t("Ten questions, and a rival to beat."),
        pain: t("Quizzes are too easy to count."),
      },
      {
        art: <CallScene />,
        body: t("In a language plan, each challenge is a call where you use what the part taught."),
        fix: t("In a language, the challenge is a conversation."),
        link: { label: t("How conversation practice works"), slug: "conversation-practice" },
        pain: t("Grammar quizzes don't prove I can speak."),
      },
      {
        art: <ReviewTimeline />,
        body: t("What you learned comes back in your days, a little before you'd forget it."),
        fix: t("And it keeps coming back after you win."),
        link: { label: t("How spaced review works"), slug: "spaced-review" },
        pain: t("I win, then forget it a month later."),
      },
      {
        art: <CertificateScene />,
        body: t("Finish every part of a course and you earn a certificate for it."),
        fix: t("Finish the course, earn a certificate."),
        link: { label: t("How certificates work"), slug: "certificates" },
        pain: t("I want something to show at the end."),
      },
    ],
    description: t(
      "Each part of your Zoonk plan ends with a challenge: ten questions against a rival, seven to win, and a rematch if you lose. Part of every plan. Start free.",
    ),
    example: goals["learn-anything"],
    lead: t(
      "Each part of your plan ends with ten questions against a rival. Get seven right to win. Lose, and you can ask for a rematch.",
    ),
    pain: t("I finish a chapter and can't tell if I learned it."),
    promise: t("Challenges at the end of each part of your plan."),
    questions: [
      {
        answer: t("Someone who'd like you to lose. You'll meet them in your first challenge."),
        id: "rival",
        question: t("Who is the rival?"),
      },
      {
        answer: t("Ask for a rematch whenever you're ready."),
        id: "lose",
        question: t("What if I lose?"),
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
