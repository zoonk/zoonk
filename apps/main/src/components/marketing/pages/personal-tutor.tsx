import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ExamSubjects } from "../scenes/exam-scenes";
import { SavedMiss } from "../scenes/practice-scenes";
import { TutorChat } from "../scenes/tutor-chat-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getPersonalTutorPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <TutorChat />,
    beats: [
      {
        art: <SavedMiss />,
        body: t(
          "After you check an answer, ask why yours was wrong, or for another way to see it.",
        ),
        headline: t("Ask why, in your own words."),
      },
      {
        art: <ExamSubjects />,
        body: t("Ask what comes next, why a topic is in your plan or how two ideas connect."),
        headline: t("Ask about the chapter, or your whole plan."),
      },
    ],
    description: t({
      description:
        "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
      message:
        "Ask about the question you're on, your answer, the lesson or your plan. Zoonk's personal tutor answers from where you are and remembers what you tell it. Start free.",
    }),
    example: goals["exam-prep"],
    questions: [
      {
        answer: t(
          "No. It's AI, answering from your lesson, your answer and your plan. AI can make mistakes. See one? Tell us and we'll look into it.",
        ),
        id: "person",
        question: t("Is it a real person?"),
      },
      {
        answer: t("Yes. You see what it remembers, undo any of it, or turn memory off."),
        id: "memory",
        question: t("Can I take back what it remembers?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "short-lessons", "mind-maps"],
    title: t({
      description:
        "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
      message: "Personal tutor: ask about the question you're on | Zoonk",
    }),
  };
}
