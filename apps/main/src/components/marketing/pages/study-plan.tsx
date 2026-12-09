import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { LessonsDoneScene, ReviewToday, WeekScene } from "../scenes/day-scenes";
import { ExamLessons } from "../scenes/exam-scenes";

export async function getStudyPlanPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);
  const limits = getFreePlanLimits();

  return {
    art: <ExamLessons />,
    beats: [
      {
        art: <WeekScene plan="exam" />,
        body: t(
          "Study three days this week or all seven. Your next lesson stays where you left it, and nothing piles up in between.",
        ),
        fix: t("Your next lesson waits for you."),
        pain: t("One bad day and the whole plan falls apart."),
      },
      {
        art: <LessonsDoneScene />,
        body: t(
          "You get about three short lessons on one topic, then a short practice on them. Do one lesson or keep going: the next few open as soon as you finish.",
        ),
        fix: t("A few minutes of study counts."),
        pain: t("Every plan I find assumes I have all day."),
      },
      {
        art: <ReviewToday />,
        body: t(
          "On a day you study, a short review brings back your mistakes and what you're about to forget.",
        ),
        fix: t("Reviews are part of the plan."),
        link: { label: t("How spaced review works"), slug: "spaced-review" },
        pain: t("I forget what I studied last month."),
      },
    ],
    description: t(
      "Tell Zoonk your goal. It builds a study plan that puts everything in order and gives you a few short lessons at a time, with reviews built in. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Tell us your goal. We put everything it takes in order and give you a few short lessons at a time. Study as much or as little as you like.",
    ),
    pain: t("I make a study plan on Sunday. By Wednesday it's dead."),
    promise: t("A study plan that goes at your pace."),
    questions: [
      {
        answer: t(
          "You pick up at the same lesson. Nothing piles up while you're away, and a short review brings back what you'd started to forget.",
        ),
        id: "time-away",
        question: t("What if I don't study for a while?"),
      },
      {
        answer: t(
          "As much as you like. Each lesson takes a few minutes, and one is enough for a day.",
        ),
        id: "time",
        question: t("How much do I have to study?"),
      },
      {
        answer: t(
          "Yes. A free account can have {goals} goals at once and {lessons} lessons a month.",
          { goals: String(limits.activeGoals), lessons: String(limits.lessonsPer30Days ?? 0) },
        ),
        id: "free",
        pricing: true,
        question: t("Can I have more than one plan for free?"),
      },
    ],
    siblings: {
      slugs: [
        "exam-prep",
        "language-learning",
        "short-lessons",
        "skip-what-you-know",
        "study-reminders",
        "spaced-review",
        "mistake-review",
      ],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What your study plan works with",
      }),
    },
    title: t("Study plan: a few lessons at a time, at your pace | Zoonk"),
  };
}
