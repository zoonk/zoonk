import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ExamLessons } from "../scenes/exam-scenes";
import { LessonStep } from "../scenes/lesson-step-scenes";
import { SavedMiss } from "../scenes/practice-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getShortLessonsPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();

  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <LessonStep />,
    beats: [
      {
        art: <SavedMiss />,
        body: t(
          "You see right away whether you got it, the right answer and one line of why. A miss is saved to come back another day.",
        ),
        headline: t("Check each answer as you go."),
      },
      {
        art: <ExamLessons />,
        body: t(
          "Your plan gives you about three lessons at a time, with the minutes each one takes, so you know before you start.",
        ),
        headline: t("Do one, or a few."),
      },
    ],
    description: t(
      "Zoonk lessons take a few minutes and give you something to do on every screen, with each answer checked as you go. Do one, or keep going. Start free.",
    ),
    example: goals["exam-prep"],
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
      freeQuestion,
    ],
    related: ["study-plan", "mind-maps", "mistake-review"],
    title: t("Short lessons: learn a few minutes at a time | Zoonk"),
  };
}
