import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { getLanguageExample } from "../language-lessons";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewTimeline, ReviewToday } from "../scenes/day-scenes";
import { MistakeNotebook } from "../scenes/exam-scenes";

export async function getSpacedReviewPage(): Promise<MarketingPageContent> {
  const [t, goals, { lessons }] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getLanguageExample(),
  ]);

  const topics = lessons.titles;

  return {
    art: <ReviewTimeline />,
    beats: [
      {
        art: <ReviewToday rows={topics} />,
        body: t(
          "After your first lesson of the day, a short review brings back what's due: ten questions at most.",
        ),
        headline: t("One short review a day."),
      },
      {
        art: <MistakeNotebook rows={topics.slice(0, 2)} />,
        body: t(
          "A wrong answer also goes to your notebook, and leaves it only when you get it right on a later day.",
        ),
        headline: t("What you miss gets its own practice."),
      },
    ],
    description: t(
      "Zoonk brings back what you learned in days, then weeks, then months, and sooner when you miss it. Reviews are already in your study plan. Start free.",
    ),
    example: goals["language-learning"],
    questions: [
      {
        answer: t(
          "It depends on how well you know it: days at first, then weeks, then months, up to a year apart.",
        ),
        id: "often",
        question: t("How often does something come back?"),
      },
      {
        answer: t("Yes. Words and grammar come back the same way."),
        id: "language",
        question: t("Does it work for languages?"),
      },
      {
        answer: t("Yes. It's part of every plan."),
        id: "free",
        question: t("Is spaced review free?"),
      },
    ],
    related: ["mistake-review", "study-plan", "short-lessons"],
    title: t("Spaced review: remember what you learn | Zoonk"),
  };
}
