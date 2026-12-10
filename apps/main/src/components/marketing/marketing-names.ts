import { getAppLocale } from "@/i18n/locale";
import {
  type FeatureGroupId,
  type FeatureSlug,
  type MarketingSlug,
  type SolutionSlug,
} from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";

type PageName = { line: string; name: string };

/** Takes the locale, so the index page's share card, which can't read root params, names them too. */
export async function getSolutionNames(locale?: string): Promise<Record<SolutionSlug, PageName>> {
  const t = await getExtracted({
    locale: locale ?? (await getAppLocale()),
    namespace: "marketing",
  });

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

type MarketingHero = { pain: string; promise: string };

/**
 * What a page's first screen says: the worry in a visitor's words, then the page's name and promise.
 * Takes the locale, so the page's share card, which can't read root params, says it too.
 */
export async function getMarketingHeroes(
  locale: string,
): Promise<Record<MarketingSlug, MarketingHero>> {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return {
    "career-change": {
      pain: t("I want a new career. I don't know what to study first."),
      promise: t("Career change: what the job asks for, in order."),
    },
    certificates: {
      pain: t("I learned it, and I have nothing to show for it."),
      promise: t("Certificates for each course and level you finish."),
    },
    challenges: {
      pain: t("I study all week and can't tell if it stuck."),
      promise: t("Challenges along the way, against a rival."),
    },
    "conversation-practice": {
      pain: t("I freeze when I have to speak."),
      promise: t("Conversation practice, out loud, before the real one."),
    },
    "exam-prep": {
      pain: t("So much to study. Where do I start?"),
      promise: t("Exam prep, a few lessons at a time."),
    },
    "grow-your-business": {
      pain: t("I need customers, and I'm guessing at how to get them."),
      promise: t("Grow your business: learn what each step takes."),
    },
    "language-learning": {
      pain: t("I know the words. Then someone talks to me."),
      promise: t("Language learning for the conversations you'll have."),
    },
    "learn-anything": {
      pain: t("I've always wanted to learn this. I never get past week one."),
      promise: t("Learn any subject, a few minutes at a time."),
    },
    "mind-maps": {
      pain: t("I can't see how it all fits together."),
      promise: t("Mind maps of your lessons and chapters."),
    },
    "mistake-review": {
      pain: t("I keep making the same mistake."),
      promise: t("Review each mistake until it's fixed."),
    },
    "mock-exams": {
      pain: t("I'll find out if I'm ready on exam day."),
      promise: t("Mock exams timed like the real one."),
    },
    "personal-tutor": {
      pain: t("I'm stuck, and there's nobody to ask."),
      promise: t({
        description:
          "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
        message: "A personal tutor for the question you're on.",
      }),
    },
    "school-and-college": {
      pain: t("I'm lost in class and the exam is in two weeks."),
      promise: t("School and college, with a plan from your own class material."),
    },
    "short-lessons": {
      pain: t("I don't have an hour to study."),
      promise: t("Short lessons, a few minutes each."),
    },
    "skip-what-you-know": {
      pain: t("Every course makes me start from chapter one."),
      promise: t("Skip what you know with a short test."),
    },
    "spaced-review": {
      pain: t("I learn it on Monday. By Friday it's gone."),
      promise: t("Spaced review, right before you'd forget."),
    },
    "study-plan": {
      pain: t("I make a study plan on Sunday. By Wednesday it's dead."),
      promise: t("A study plan, a few lessons at a time."),
    },
    "study-reminders": {
      pain: t("I mean to study. Then the day is over."),
      promise: t("Study reminders at the time you pick."),
    },
    "writing-feedback": {
      pain: t("I write essays and nobody marks them."),
      promise: t("Writing feedback by your exam's own criteria."),
    },
    "your-own-material": {
      pain: t("What's on my test is in my teacher's slides."),
      promise: t("A study plan from your own material."),
    },
  };
}

/** Each index page's heading, which its share card shows too. */
export async function getMarketingIndexTitles(locale: string) {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return {
    features: t("Everything your plan does for you."),
    solutions: t("One plan for whatever you're learning."),
  };
}

/** Takes the locale, so the index page's share card, which can't read root params, names them too. */
export async function getFeatureNames(locale?: string): Promise<Record<FeatureSlug, PageName>> {
  const t = await getExtracted({
    locale: locale ?? (await getAppLocale()),
    namespace: "marketing",
  });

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
    everyDay: t({
      description: "A group of features a learner uses each time they study.",
      message: "Each time you study",
    }),
    soItSticks: t({
      description: "A group of features that help you remember what you learned.",
      message: "So it sticks",
    }),
  };
}
