import {
  type FeatureGroupId,
  type FeatureSlug,
  type SolutionSlug,
} from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";

type PageName = { line: string; name: string };

export async function getSolutionNames(): Promise<Record<SolutionSlug, PageName>> {
  const t = await getExtracted("marketing");

  return {
    "career-change": {
      line: t("What to study, and in what order"),
      name: t({ description: "A page for people changing careers.", message: "Career change" }),
    },
    "exam-prep": {
      line: t("Everything on the exam, what counts most first"),
      name: t({ description: "A page for people studying for an exam.", message: "Exam prep" }),
    },
    "grow-your-business": {
      line: t("Learn to find customers and grow an audience"),
      name: t({
        description: "A page for people learning to grow their own business.",
        message: "Grow your business",
      }),
    },
    "language-learning": {
      line: t("The language for the situations you'll be in"),
      name: t("Language learning"),
    },
    "learn-anything": {
      line: t("A course from scratch, or a short answer"),
      name: t({
        description: "A page for people learning any subject out of curiosity.",
        message: "Any subject",
      }),
    },
    "school-and-college": {
      line: t("A plan from your own class material"),
      name: t({
        description: "A page for students in school or at university.",
        message: "School and college",
      }),
    },
  };
}

export async function getSolutionPains(): Promise<Record<SolutionSlug, string>> {
  const t = await getExtracted("marketing");

  return {
    "career-change": t("I want a new career. I don't know what to study first."),
    "exam-prep": t("So much to study. Where do I start?"),
    "grow-your-business": t("I need customers, and I'm guessing at how to get them."),
    "language-learning": t("I know the words. Then someone talks to me."),
    "learn-anything": t("I've always wanted to learn this. I never get past week one."),
    "school-and-college": t("I'm lost in class and the exam is in two weeks."),
  };
}

export async function getFeatureNames(): Promise<Record<FeatureSlug, PageName>> {
  const t = await getExtracted("marketing");

  return {
    certificates: { line: t("One for each course or level you finish"), name: t("Certificates") },
    challenges: {
      line: t("A rival to beat along the way"),
      name: t({
        description:
          "A page about the Trickster, a rival the learner fights every few topics, and the bigger fight at the end of each part of a plan.",
        message: "Challenges",
      }),
    },
    "conversation-practice": {
      line: t("Talk through real situations, out loud"),
      name: t("Conversation practice"),
    },
    "mind-maps": { line: t("A lesson or a chapter on one page"), name: t("Mind maps") },
    "mistake-review": {
      line: t("Every miss comes back until you get it right"),
      name: t("Mistake review"),
    },
    "mock-exams": {
      line: t("The real exam's sections and clock"),
      name: t({
        description:
          "The page's name, as people search for it: full practice exams timed like the real one.",
        message: "Mock exams",
      }),
    },
    "personal-tutor": {
      line: t({
        description:
          "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
        message: "Ask about the question you're on",
      }),
      name: t({
        description:
          "The page's name, as people search for it: help you can ask for while studying.",
        message: "Personal tutor",
      }),
    },
    "short-lessons": {
      line: t("A few minutes, something to do on each screen"),
      name: t("Short lessons"),
    },
    "skip-what-you-know": {
      line: t("A short test finds what you already know"),
      name: t("Skip what you know"),
    },
    "spaced-review": {
      line: t("What you learned returns before you forget it"),
      name: t("Spaced review"),
    },
    "study-plan": {
      line: t("A few lessons at a time, as often as you like"),
      name: t("Study plan"),
    },
    "study-reminders": { line: t("An email at the time you pick"), name: t("Study reminders") },
    "writing-feedback": {
      line: t("Your essay scored by the exam's own criteria"),
      name: t("Writing feedback"),
    },
    "your-own-material": {
      line: t("A plan built from your PDF, notes or syllabus"),
      name: t("Your own material"),
    },
  };
}

export async function getFeatureGroupNames(): Promise<Record<FeatureGroupId, string>> {
  const t = await getExtracted("marketing");

  return {
    beforeTheRealThing: t({
      description: "A group of features used to get ready for an exam or a real conversation.",
      message: "Before the real thing",
    }),
    everyDay: t({ description: "A group of features used each day.", message: "Every day" }),
    soItSticks: t({
      description: "A group of features that help you remember what you learned.",
      message: "So it sticks",
    }),
  };
}
