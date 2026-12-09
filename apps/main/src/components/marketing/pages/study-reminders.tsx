import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReminderScene, WeekScene } from "../scenes/day-scenes";
import { ExamLessons } from "../scenes/exam-scenes";
import { LessonStep } from "../scenes/lesson-step-scenes";

export async function getStudyRemindersPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ReminderScene />,
    beats: [
      {
        art: <ExamLessons />,
        body: t("Open Zoonk and your next lessons are there, with the minutes each one takes."),
        fix: t("Your next lesson is ready."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("When I sit down, I don't know where to start."),
      },
      {
        art: <LessonStep />,
        body: t("Lessons take a few minutes each, so a bus ride or a coffee is enough."),
        fix: t("A few minutes is enough."),
        link: { label: t("How short lessons work"), slug: "short-lessons" },
        pain: t("I only have a few minutes here and there."),
      },
      {
        art: <WeekScene plan="exam" />,
        body: t("Nothing piles up while you're away. The lesson you left is still the next one."),
        fix: t("Come back to the same lesson."),
        pain: t("I stop for a few days, and starting again feels like too much."),
      },
    ],
    description: t(
      "Pick a time and Zoonk emails you each day with what comes next in your study plan. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Pick a time and we email you each day with what comes next in your plan. On a day you've already studied, we don't.",
    ),
    pain: t("I mean to study. Then the day is over."),
    promise: t("Study reminders at the time you pick."),
    questions: [
      {
        answer: t(
          "Not yet. Reminders come by email for now. The iPhone and Android apps, coming soon, will bring notifications.",
        ),
        id: "notifications",
        question: t("Do you send notifications to my phone?"),
      },
      {
        answer: t(
          "Once a day at most, at the time you pick. After a week without studying, they pause until you're back.",
        ),
        id: "often",
        question: t("How often will you email me?"),
      },
      {
        answer: t("Yes. They're part of every plan."),
        id: "free",
        question: t("Are reminders free?"),
      },
    ],
    siblings: {
      slugs: ["study-plan", "short-lessons", "language-learning", "exam-prep", "spaced-review"],
      title: t("What reminders work with"),
    },
    title: t("Study reminders: an email at the time you pick | Zoonk"),
  };
}
