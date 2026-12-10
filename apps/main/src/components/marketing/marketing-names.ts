import { getAppLocale } from "@/i18n/locale";
import {
  type FeatureGroupId,
  type FeatureSlug,
  type MarketingSlug,
  type SolutionSlug,
  type ToolSlug,
  isSolutionSlug,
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
      line: t({
        description: "The one line under Any subject in menus and cards: what a visitor gets.",
        message: "A course on anything you're curious about",
      }),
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

type MarketingHero = { promise: string };

/**
 * A page's headline: the words people search for, and on a solution page the visitor's own question.
 * Takes the locale, so the page's share card, which can't read root params, says it too.
 */
export async function getMarketingHeroes(
  locale: string,
): Promise<Record<MarketingSlug, MarketingHero>> {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return {
    "career-change": {
      promise: t({
        description:
          "The Career change page's headline, as a visitor changing careers would ask it.",
        message: "Career change: what do I need to learn?",
      }),
    },
    certificates: { promise: t("Certificates for each course and level you finish.") },
    challenges: { promise: t("Challenges along the way, against a rival.") },
    "conversation-practice": {
      promise: t("Conversation practice, out loud, before the real one."),
    },
    "exam-prep": {
      promise: t({
        description:
          "The Exam prep page's headline, as a visitor studying for an exam would ask it.",
        message: "Exam prep: where do I even start?",
      }),
    },
    "grow-your-business": {
      promise: t({
        description: "The Grow your business page's headline, as a business owner would ask it.",
        message: "Grow your business: what should I learn first?",
      }),
    },
    "language-learning": {
      promise: t({
        description:
          "The Language learning page's headline, as a visitor learning a language would ask it.",
        message: "Language learning: when will I actually speak?",
      }),
    },
    "learn-anything": {
      promise: t({
        description:
          "The page's headline for learning any subject, as a curious visitor would ask it.",
        message: "Learn any subject: where do I begin?",
      }),
    },
    "mind-maps": {
      promise: t({
        description:
          "The Mind map maker page's headline, over the box where a visitor types a topic or adds their notes to get a mind map.",
        message: "Make a mind map of any topic.",
      }),
    },
    "mistake-review": { promise: t("Review each mistake until it's fixed.") },
    "mock-exams": { promise: t("Mock exams timed like the real one.") },
    "personal-tutor": {
      promise: t({
        description:
          "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
        message: "A personal tutor for the question you're on.",
      }),
    },
    "school-and-college": {
      promise: t({
        description: "The School and college page's headline, as a student would ask it.",
        message: "School and college: how do I keep up?",
      }),
    },
    "short-lessons": {
      promise: t({
        description:
          "The Ask a question page's headline, over the box where a visitor types a question or adds a photo of a page; the answer is a short lesson.",
        message: "Any question, explained in a short lesson.",
      }),
    },
    "skip-what-you-know": { promise: t("Skip what you know with a short test.") },
    "spaced-review": { promise: t("Spaced review, right before you'd forget.") },
    "study-plan": { promise: t("A study plan, a few lessons at a time.") },
    "study-reminders": { promise: t("Study reminders at the time you pick.") },
    "writing-feedback": { promise: t("Writing feedback by your exam's own criteria.") },
    "your-own-material": { promise: t("A study plan from your own material.") },
  };
}

/** Each index page's heading, which its share card shows too. */
export async function getMarketingIndexTitles(locale: string) {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return {
    features: t("Everything your plan does for you."),
    solutions: t({
      description: "The Solutions page's headline, above the goal box and its examples.",
      message: "What do you want to learn?",
    }),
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
    learn: t({
      description:
        "A group of features in the menu: what helps you learn (lessons, the tutor, mind maps, reviews). A verb.",
      message: "Learn",
    }),
    plan: t({
      description:
        "A group of features in the menu: what builds and keeps your study plan. A verb.",
      message: "Plan",
    }),
    practice: t({
      description:
        "[noun] A group of features in the menu: practicing for the real thing (mock exams, speaking, essays, challenges).",
      id: "featureGroupPractice",
      message: "Practice",
    }),
  };
}

/** The free tools' names, as people search for them; their pages keep the feature's place too. */
export async function getToolNames(locale?: string): Promise<Record<ToolSlug, string>> {
  const t = await getExtracted({
    locale: locale ?? (await getAppLocale()),
    namespace: "marketing",
  });

  return {
    "mind-maps": t({
      description:
        "A free tool's name in the menu: it makes a mind map from a topic or the visitor's notes.",
      message: "Mind map maker",
    }),
    "short-lessons": t({
      description:
        "A free tool's name in the menu: the visitor asks a question or sends a photo of a page and gets it explained.",
      message: "Ask a question",
    }),
    "study-plan": t({
      description: "A free tool's name in the menu: it makes a study plan from the visitor's goal.",
      message: "Study plan maker",
    }),
  };
}

export async function getToolGroupName(): Promise<string> {
  const t = await getExtracted("marketing");

  return t({
    description:
      "A group in the Features menu and the footer: tools a visitor can use right away, free, without an account.",
    message: "Free tools",
  });
}

export async function getMarketingName(slug: MarketingSlug): Promise<PageName> {
  if (isSolutionSlug(slug)) {
    const names = await getSolutionNames();
    return names[slug];
  }

  const names = await getFeatureNames();
  return names[slug];
}
