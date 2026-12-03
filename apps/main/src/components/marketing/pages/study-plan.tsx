import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MissedDay, ReviewToday } from "../scenes/day-scenes";
import { DeadPlan } from "../scenes/every-day-pains";
import { ExamDay, ExamSubjects } from "../scenes/exam-scenes";

export async function getStudyPlanPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);
  const limits = getFreePlanLimits();

  return {
    art: <DeadPlan />,
    beats: [
      {
        art: <ExamDay />,
        body: t(
          "Each day is a short list of what's new, what to review and what to practice, with the minutes each one takes.",
        ),
        fix: t("Today is planned before you open it."),
        pain: t("Planning takes longer than studying."),
      },
      {
        art: <MissedDay plan="exam" />,
        body: t(
          "What's left moves into the next days. If you fall behind, you choose: add time, keep your time, or see what changes first.",
        ),
        fix: t("Miss a day and what's left comes first."),
        pain: t("One bad day and the whole plan falls apart."),
      },
      {
        art: <ExamSubjects />,
        body: t(
          "Pick the minutes you have each day, and the plan fits your goal into them, part by part.",
        ),
        fix: t("Sized to the minutes you have."),
        pain: t("Every plan I find assumes I have all day."),
      },
      {
        art: <ReviewToday />,
        body: t(
          "Your days mix in short reviews of what you learned before, timed for right before you'd forget it.",
        ),
        fix: t("Reviews are part of the plan."),
        link: { label: t("How spaced review works"), slug: "spaced-review" },
        pain: t("I forget what I studied last month."),
      },
    ],
    description: t(
      "Tell Zoonk your goal and the minutes you have. It builds a study plan for each day that moves when you miss one and shows every change before it makes it. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Tell us your goal and the minutes you have each day. We plan each day, and when you miss one, the plan moves with you.",
    ),
    pain: t("I make a study plan on Sunday. By Wednesday it's dead."),
    promise: t("A study plan that moves when your week does."),
    questions: [
      {
        answer: t(
          "What's left comes first the next day. If you fall behind, we ask whether to add time or keep your time, and show what changes before you choose.",
        ),
        id: "missed-day",
        question: t("What if I miss a day?"),
      },
      {
        answer: t("Yes. Change your minutes a day whenever you want, and your plan fits to them."),
        id: "time",
        question: t("Can I change how much time I study?"),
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
    title: t("Study plan: a plan for each day that fits your time | Zoonk"),
  };
}
