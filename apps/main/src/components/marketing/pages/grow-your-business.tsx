import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewToday } from "../scenes/day-scenes";
import { BusinessLessonStep } from "../scenes/lesson-step-scenes";
import { BusinessPlan } from "../scenes/plan-scenes";
import { GuessworkChart } from "../scenes/solution-pains";
import { BusinessChat } from "../scenes/tutor-chat-scenes";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getGrowYourBusinessPage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  const lessons = getFreePlanLimits().lessonsPer30Days ?? 0;

  return {
    art: <GuessworkChart />,
    beats: [
      {
        art: <BusinessPlan />,
        body: t(
          "Your goal becomes parts, each with its lessons: who your customers are, where they look, what to offer them and how to ask for the sale.",
        ),
        fix: t("What your next step takes, in order."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("I don't know what I don't know."),
      },
      {
        art: <BusinessLessonStep />,
        body: t(
          "Each lesson takes a few minutes and has something to do on every screen, so you can study between customers.",
        ),
        fix: t("Lessons that fit between everything else."),
        link: { label: t("How short lessons work"), slug: "short-lessons" },
        pain: t("Running the business takes my whole day."),
      },
      {
        art: <BusinessChat />,
        body: t(
          "Stuck on a lesson? Ask about it in your own words. The answer starts from the question you're on, the lesson and your plan.",
        ),
        fix: t({
          description:
            "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
          message: "Ask about the question you're on.",
        }),
        link: { label: t("How asking works"), slug: "personal-tutor" },
        pain: t("Courses never talk about a business like mine."),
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
          "What you learned comes back in your day a little before you'd forget it, so it's there when you need it.",
        ),
        fix: t("It comes back before you forget it."),
        link: { label: t("How spaced review works"), slug: "spaced-review" },
        pain: t("I read a book about sales and forgot it in a week."),
      },
    ],
    description: t(
      "Tell Zoonk your next step, like your first customers or a bigger audience. It builds a plan of short lessons on what that step takes, a few minutes a day. Start free.",
    ),
    example: goals["grow-your-business"],
    lead: t(
      "Tell us your next step: your first customers, an audience, more sales. You get a plan of short lessons on what it takes.",
    ),
    pain: t("I need customers, and I'm guessing at how to get them."),
    promise: t("Grow your business: learn what each step takes."),
    questions: [
      {
        answer: t(
          "No one can promise that, and we don't. Zoonk teaches what's behind it, like finding customers, making an offer and selling. What you do with them is yours.",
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
      {
        answer: t(
          "You start free, no account needed, and a free account gives you {count} lessons a month.",
          { count: String(lessons) },
        ),
        id: "free",
        pricing: true,
        question: t("Is it free?"),
      },
      aiQuestion,
    ],
    siblings: {
      slugs: [
        "study-plan",
        "short-lessons",
        "personal-tutor",
        "spaced-review",
        "your-own-material",
        "mind-maps",
        "study-reminders",
        "certificates",
      ],
      title: t("Everything your business plan comes with"),
    },
    title: t("Grow your business: learn what your next step takes | Zoonk"),
  };
}
