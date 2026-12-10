import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ChallengeScene } from "../scenes/challenge-scenes";
import { QuantumLessonStep } from "../scenes/lesson-step-scenes";
import { ShortAnswer, TopicCourse } from "../scenes/plan-scenes";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";

export async function getLearnAnythingPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();

  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  return {
    art: <TopicCourse />,
    beats: [
      {
        art: <QuantumLessonStep />,
        body: t(
          "Each lesson takes a few minutes and asks something of you on every screen, so you're doing, not watching.",
        ),
        feature: "short-lessons",
        headline: t("Lessons of a few minutes, with something to do."),
      },
      {
        art: <ShortAnswer />,
        body: t(
          "Not every question needs a course. Ask one and get a short explanation you can read in about five minutes.",
        ),
        headline: t("Or ask one question, and read the answer in five."),
      },
      {
        art: <ChallengeScene fight="short" />,
        body: t(
          "Every few topics, you face a rival in a short challenge on what you studied, and each part of your plan ends with a bigger one. Lose, and you can try again.",
        ),
        feature: "challenges",
        headline: t("A rival to beat along the way."),
      },
    ],
    description: t(
      "Tell Zoonk what you're curious about. You get a course from scratch in lessons of a few minutes, or a short answer you can read in five. Start free.",
    ),
    example: goals["learn-anything"],
    questions: [
      {
        answer: t(
          "Anything you can learn by reading and practicing: science, history, art, music theory, how money works, and much more.",
        ),
        id: "what",
        question: t("What can I learn?"),
      },
      {
        answer: t(
          "As much as you like. Each lesson takes a few minutes, and one is enough for a day.",
        ),
        id: "time",
        question: t("How much time does it take?"),
      },
      aiQuestion,
      freeQuestion,
    ],
    related: [
      "short-lessons",
      "study-plan",
      "spaced-review",
      "mind-maps",
      "challenges",
      "personal-tutor",
      "study-reminders",
      "certificates",
    ],
    title: t("Learn anything: a course from scratch, a few minutes at a time | Zoonk"),
  };
}
