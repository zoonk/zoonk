import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ExamLessons } from "../scenes/exam-scenes";
import { LessonStep } from "../scenes/lesson-step-scenes";
import { MindMap } from "../scenes/mind-map-scenes";
import { SavedMiss } from "../scenes/practice-scenes";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getShortLessonsPage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  const limits = getFreePlanLimits();

  return {
    art: <LessonStep />,
    beats: [
      {
        art: <SavedMiss />,
        body: t(
          "You see right away whether you got it, the right answer and one line of why. A miss is saved to come back another day.",
        ),
        fix: t("Check each answer as you go."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("I never know if I got it."),
      },
      {
        art: <ExamLessons />,
        body: t(
          "Your plan gives you about three lessons at a time, with the minutes each one takes, so you know before you start.",
        ),
        fix: t("Do one, or a few."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("I can't fit a course into my day."),
      },
      {
        art: <MindMap />,
        body: t(
          "A lesson on a subject ends with a mind map: the idea and its parts, to look back at any time.",
        ),
        fix: t("Each lesson on one page."),
        link: { label: t("How mind maps work"), slug: "mind-maps" },
        pain: t("I finish a lesson and it's a blur."),
      },
    ],
    description: t(
      "Zoonk lessons take a few minutes and give you something to do on every screen, with each answer checked as you go. Do one, or keep going. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Each lesson takes a few minutes and gives you something to do on every screen, with each answer checked as you go.",
    ),
    questions: [
      {
        answer: t("A few minutes. Your plan shows the minutes for each one."),
        id: "length",
        question: t("How long is a lesson?"),
      },
      {
        answer: t(
          "Answer questions, put steps in order and match pairs. Some subjects let you run code, query a table, read a map or a chart, or play notes.",
        ),
        id: "what-you-do",
        question: t("What do I do in a lesson?"),
      },
      {
        answer: t(
          "Lessons start from something you already know and use an everyday example for the hard part. If you already work in the field, tell us and they're written for someone who does.",
        ),
        id: "level",
        question: t("What if I'm a complete beginner?"),
      },
      {
        answer: t(
          "Yes. Zoonk works in your phone's browser. The iPhone and Android apps are coming soon.",
        ),
        id: "phone",
        question: t("Can I study on my phone?"),
      },
      {
        answer: t(
          "You can try {guest} lessons with no account. A free account gives you {lessons} lessons a month.",
          {
            guest: String(limits.guestLessons ?? 0),
            lessons: String(limits.lessonsPer30Days ?? 0),
          },
        ),
        id: "free",
        pricing: true,
        question: t("Are lessons free?"),
      },
      aiQuestion,
    ],
    siblings: {
      slugs: [
        "study-plan",
        "mind-maps",
        "mistake-review",
        "spaced-review",
        "learn-anything",
        "exam-prep",
      ],
      title: t("What short lessons work with"),
    },
    title: t("Short lessons: learn a few minutes at a time | Zoonk"),
  };
}
