import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewToday } from "../scenes/day-scenes";
import { BusinessLessonStep } from "../scenes/lesson-step-scenes";
import { BusinessPlan } from "../scenes/plan-scenes";
import { BusinessChat } from "../scenes/tutor-chat-scenes";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";

export async function getGrowYourBusinessPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();

  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  return {
    art: <BusinessPlan />,
    beats: [
      {
        art: <BusinessLessonStep />,
        body: t(
          "Each lesson takes a few minutes and has something to do on every screen, so you can study between customers.",
        ),
        feature: "short-lessons",
        headline: t("Lessons that fit between everything else."),
      },
      {
        art: <BusinessChat />,
        body: t(
          "Stuck on a lesson? Ask about it in your own words. The answer starts from the question you're on, the lesson and your plan.",
        ),
        feature: "personal-tutor",
        headline: t({
          description:
            "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
          message: "Ask about the question you're on.",
        }),
      },
      {
        art: (
          <ReviewToday
            rows={[
              t("Who your first customers are"),
              t("Where they already look"),
              t("Your first offer"),
            ]}
          />
        ),
        body: t(
          "What you learned comes back a little before you'd forget it, so it's there when you need it.",
        ),
        feature: "spaced-review",
        headline: t("It comes back before you forget it."),
      },
    ],
    description: t(
      "Tell Zoonk your next step, like your first customers or a bigger audience. It builds a plan of short lessons on what that step takes. Start free.",
    ),
    example: goals["grow-your-business"],
    questions: [
      {
        answer: t(
          "No one can promise that, and we don't. We teach what's behind it, like finding customers, making an offer and selling. What you do with them is yours.",
        ),
        id: "promise",
        question: t("Will this get me customers?"),
      },
      {
        answer: t(
          "Finding customers, building an audience, selling, pricing, writing for your website, running the numbers. Tell us your next step and the plan follows it.",
        ),
        id: "what",
        question: t("What can I learn?"),
      },
      aiQuestion,
      freeQuestion,
    ],
    related: [
      "study-plan",
      "short-lessons",
      "personal-tutor",
      "spaced-review",
      "your-own-material",
      "mind-maps",
      "study-reminders",
      "certificates",
    ],
    title: t("Grow your business: learn what your next step takes | Zoonk"),
  };
}
