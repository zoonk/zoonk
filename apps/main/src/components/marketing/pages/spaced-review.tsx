import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { getLanguageDay } from "../language-day";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewTimeline, ReviewToday } from "../scenes/day-scenes";
import { MistakeNotebook } from "../scenes/exam-scenes";
import { LanguageLessonStep } from "../scenes/lesson-step-scenes";
import { FadingWords } from "../scenes/sticks-pains";

export async function getSpacedReviewPage(): Promise<MarketingPageContent> {
  const [t, goals, day] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getLanguageDay(),
  ]);

  const topics = day.steps.slice(1).map((step) => step.title);

  return {
    art: <FadingWords />,
    beats: [
      {
        art: <ReviewTimeline />,
        body: t(
          "Get one right and its next review is further away. Miss it and it's back sooner. There's nothing to schedule.",
        ),
        fix: t("We work out when each one comes back."),
        pain: t("I don't know when to review."),
      },
      {
        art: <ReviewToday rows={topics} />,
        body: t("Your day has a short review of what's due, next to what's new."),
        fix: t("A few minutes of review in each day."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("Reviewing takes all my time."),
      },
      {
        art: <MistakeNotebook rows={topics.slice(0, 2)} />,
        body: t(
          "A wrong answer also goes to your notebook, and leaves it only when you get it right on a later day.",
        ),
        fix: t("What you miss gets its own practice."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("The ones I miss are the ones I never review."),
      },
      {
        art: <LanguageLessonStep />,
        body: t("A review asks you a question, like a lesson does, so you remember by using it."),
        fix: t("Reviews ask, they don't just show."),
        pain: t("Flashcards feel like a chore."),
      },
    ],
    description: t(
      "Zoonk brings back what you learned in days, then weeks, then months, and sooner when you miss it. Reviews are already in your study plan. Start free.",
    ),
    example: goals["language-learning"],
    lead: t(
      "What you learn comes back in days, then weeks, then months, and sooner when you miss it. It's already in your day.",
    ),
    pain: t("I learn it on Monday. By Friday it's gone."),
    promise: t("Spaced review, right before you'd forget."),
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
    siblings: {
      slugs: ["mistake-review", "language-learning", "exam-prep", "study-plan", "short-lessons"],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What spaced review works with",
      }),
    },
    title: t("Spaced review: remember what you learn | Zoonk"),
  };
}
