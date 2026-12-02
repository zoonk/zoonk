import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ChallengeScene } from "../scenes/challenge-scenes";
import { QuantumLessonStep } from "../scenes/lesson-step-scenes";
import { ShortAnswer, TopicCourse } from "../scenes/plan-scenes";
import { StalledWeeks } from "../scenes/solution-pains";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getLearnAnythingPage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  const limits = getFreePlanLimits();

  return {
    art: <StalledWeeks />,
    beats: [
      {
        art: <TopicCourse />,
        body: t(
          "We lay the subject out from its first idea, in chapters of short lessons, at the minutes a day you pick.",
        ),
        fix: t("A course from scratch, chapter by chapter."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("I don't know where to begin."),
      },
      {
        art: <QuantumLessonStep />,
        body: t(
          "Each lesson takes a few minutes and asks something of you on every screen, so you're doing, not watching.",
        ),
        fix: t("Lessons of a few minutes, with something to do."),
        link: { label: t("How short lessons work"), slug: "short-lessons" },
        pain: t("Long videos put me to sleep."),
      },
      {
        art: <ShortAnswer />,
        body: t(
          "Not every question needs a course. Ask one and get a short explanation you can read in about five minutes.",
        ),
        fix: t("Or ask one question, and read the answer in five."),
        pain: t("Sometimes I only want to understand one thing."),
      },
      {
        art: <ChallengeScene fight="week" />,
        body: t(
          "Each week brings a short challenge against a rival on what you studied, and each part of your plan ends with a bigger one. Lose, and you can try again the same week.",
        ),
        fix: t("A rival to beat every week."),
        link: { label: t("How challenges work"), slug: "challenges" },
        pain: t("I finish a chapter and can't tell if I learned it."),
      },
    ],
    description: t(
      "Tell Zoonk what you're curious about. You get a course from scratch in lessons of a few minutes a day, or a short answer you can read in five. Start free.",
    ),
    example: goals["learn-anything"],
    lead: t(
      "Tell us what you're curious about. You get a course from scratch in lessons of a few minutes, or a short answer you can read in five.",
    ),
    pain: t("I've always wanted to learn this. I never get past week one."),
    promise: t("Learn any subject, a few minutes a day."),
    questions: [
      {
        answer: t(
          "Anything you can learn by reading and practicing: science, history, art, music theory, how money works, and much more.",
        ),
        id: "what",
        question: t("What can I learn?"),
      },
      {
        answer: t("You pick the minutes a day. Each lesson takes a few minutes."),
        id: "time",
        question: t("How much time does it take?"),
      },
      {
        answer: t(
          "Yes. A free account can have {goals} goals at once and {lessons} lessons a month.",
          { goals: String(limits.activeGoals), lessons: String(limits.lessonsPer30Days ?? 0) },
        ),
        id: "free",
        pricing: true,
        question: t("Can I learn more than one thing for free?"),
      },
      aiQuestion,
    ],
    siblings: {
      slugs: [
        "short-lessons",
        "study-plan",
        "spaced-review",
        "mind-maps",
        "challenges",
        "personal-tutor",
        "study-reminders",
        "certificates",
      ],
      title: t("Everything your plan comes with"),
    },
    title: t("Learn anything: a course from scratch, a few minutes a day | Zoonk"),
  };
}
