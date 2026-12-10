import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReminderScene } from "../scenes/day-scenes";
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
        headline: t("Your next lesson is ready."),
      },
      {
        art: <LessonStep />,
        body: t("Lessons take a few minutes each, so a bus ride or a coffee is enough."),
        headline: t("A few minutes is enough."),
      },
    ],
    description: t(
      "Pick a time and Zoonk emails you each day with what comes next in your study plan. Start free.",
    ),
    example: goals["exam-prep"],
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
    related: ["study-plan", "short-lessons", "spaced-review"],
    title: t("Study reminders: an email at the time you pick | Zoonk"),
  };
}
