import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MissedDay, ReminderScene } from "../scenes/day-scenes";
import { DayFillsUp } from "../scenes/every-day-pains";
import { ExamDay } from "../scenes/exam-scenes";
import { LessonStep } from "../scenes/lesson-step-scenes";

export async function getStudyRemindersPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <DayFillsUp />,
    beats: [
      {
        art: <ReminderScene />,
        body: t(
          "Pick the time, to the quarter hour, and the email comes then. After a week without studying, reminders pause until you're back.",
        ),
        fix: t("An email at the time you pick."),
        pain: t("I forget until it's too late."),
      },
      {
        art: <ExamDay />,
        body: t(
          "Open Zoonk and today's lessons are already there, with the minutes each one takes.",
        ),
        fix: t("Today is already planned."),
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
        art: <MissedDay plan="exam" />,
        body: t(
          "What's left comes first the next day. Fall behind, and you choose whether to add time or keep yours.",
        ),
        fix: t("Miss a day and the plan moves with you."),
        pain: t("I skip one day and feel too far behind to come back."),
      },
    ],
    description: t(
      "Pick a time and Zoonk emails you when it's time to study, with your day already planned. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Pick a time and we email you when it's time to study. When you open Zoonk, today is already planned.",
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
          "At the time you pick. After a week without studying, they pause until you're back.",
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
