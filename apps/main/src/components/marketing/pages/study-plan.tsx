import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { LessonsDoneScene, WeekScene } from "../scenes/day-scenes";
import { ExamLessons } from "../scenes/exam-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getStudyPlanPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ExamLessons />,
    beats: [
      {
        art: <WeekScene plan="exam" />,
        body: t(
          "Study three days this week or all seven. Your next lesson stays where you left it, and nothing piles up in between.",
        ),
        headline: t("Your next lesson waits for you."),
      },
      {
        art: <LessonsDoneScene />,
        body: t(
          "You get about three short lessons on one topic, then a short practice on them. Do one lesson or keep going: the next few open as soon as you finish.",
        ),
        headline: t("A few minutes of study counts."),
      },
    ],
    description: t(
      "Tell Zoonk your goal. It builds a study plan that puts everything in order and gives you a few short lessons at a time, with reviews built in. Start free.",
    ),
    example: goals["exam-prep"],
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
      freeQuestion,
    ],
    related: ["short-lessons", "skip-what-you-know", "study-reminders"],
    title: t("Study plan: a few lessons at a time, as often as you like | Zoonk"),
  };
}
