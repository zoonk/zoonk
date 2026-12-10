import { AskHero } from "@/components/tools/tool-heroes";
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
      "Ask any question, or send a photo of a page, and get it explained in a short lesson with something to do on every screen. Free, no account needed.",
    ),
    example: goals["exam-prep"],
    questions: [
      {
        answer: t(
          "Yes. Take a photo of the page and ask about it, or just send it, and the lesson explains what's on it. It's yours alone.",
        ),
        id: "photo",
        question: t("Can I ask about a page from my book?"),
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
    title: t("Ask a question, get a short lesson that explains it | Zoonk"),
    tool: <AskHero />,
  };
}
