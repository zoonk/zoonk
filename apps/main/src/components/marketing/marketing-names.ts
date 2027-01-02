import {
  type FeatureGroupId,
  type FeatureSlug,
  type SolutionSlug,
  type ToolSlug,
} from "@/lib/public/marketing-pages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";

/** `short` is a line short enough for the Features menu, where the index's line runs long. */
type PageName = { line: string; name: string; short?: string };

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
      line: t("The language for the situations you’ll be in"),
      name: t("Language learning"),
    },
    "learn-anything": {
      line: t({
        description: "The one line under Any subject in menus and cards: what a visitor gets.",
        message: "A course on anything you’re curious about",
      }),
      name: t({
        description: "[any-topic] A page for people learning any subject out of curiosity.",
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

/** The highlighted phrase as plain words, for a share card and search results. */
const plain = (chunks: string) => chunks;

/** Each index page's heading as plain words, which its share card and search results show. */
export async function getMarketingIndexTitles(locale: string) {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return {
    features: t.markup({
      description:
        "The Features page's short headline, also used in the menu. Keep it under 45 characters where possible and put the emphasis on finishing. <em> marks the highlighted phrase.",
      message: "Everything it takes to <em>finish what you start.</em>",
      values: { em: plain },
    }),
    solutions: t.markup({
      description:
        "The Solutions page's headline: any goal begins with one sentence the visitor types. <em> marks the highlighted phrase.",
      message: "Every goal starts with <em>one sentence.</em>",
      values: { em: plain },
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
    "conversation-practice": {
      line: t("Real situations, out loud"),
      name: t("Conversation practice"),
    },
    "hands-on-practice": {
      line: t("See how it works, then try it yourself"),
      name: t("Hands-on practice"),
      short: t("Try it in the lesson"),
    },
    "mind-maps": { line: t("A whole lesson or chapter on one page"), name: t("Mind maps") },
    "mistake-review": {
      line: t("Every miss comes back until you get it right"),
      name: t("Mistake review"),
    },
    "mock-exams": {
      line: t("The real exam’s sections and clock"),
      name: t({
        description:
          "The page's name, as people search for it: full practice exams timed like the real one.",
        message: "Mock exams",
      }),
    },
    "personal-page": {
      line: t({
        description:
          "The one line under Personal page in menus and cards: what somebody's own page shows other people.",
        message: "Your work and what you can do",
      }),
      name: t({
        description:
          "A feature's name, as people search for it: a page about one person, for others to open. A web page, not a settings profile.",
        message: "Personal page",
      }),
    },
    "personal-tutor": {
      line: t({
        description:
          "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
        message: "Ask about the question you’re on",
      }),
      name: t({
        description:
          "The page's name, as people search for it: help you can ask for while studying.",
        message: "Personal tutor",
      }),
    },
    "short-lessons": {
      line: t("A short explanation, then you try it yourself"),
      name: t("Short lessons"),
      short: t({
        description:
          "Short lessons' one line in the Features menu, where it must fit one line: the learner tries the skill just explained.",
        message: "Practice by doing",
      }),
    },
    "skip-what-you-know": {
      line: t("A short test finds what you already know"),
      name: t("Skip what you know"),
    },
    "spaced-review": {
      line: t("What you learned returns before you forget it"),
      name: t("Spaced review"),
    },
    "study-plan": { line: t("The next few lessons, always ready"), name: t("Study plan") },
    "study-reminders": { line: t("An email at the time you pick"), name: t("Study reminders") },
    trickster: {
      line: t("A rival to beat along the way"),
      name: t({
        description:
          "A page about the Trickster, a rival the learner fights every few stages of a plan.",
        message: "The Trickster",
      }),
    },
    "writing-feedback": {
      line: t("Your essay scored by the exam’s own criteria"),
      name: t("Writing feedback"),
    },
    "your-own-material": {
      line: t("A plan built from your PDF or notes"),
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
        "[noun] A group of features in the menu: practicing for the real thing (mock exams, speaking, essays, the Trickster).",
      id: "featureGroupPractice",
      message: "Practice",
    }),
  };
}

/** The tools' names, as people search for them, and their lines; their pages keep the feature's place too. */
export async function getToolNames(): Promise<Record<ToolSlug, PageName>> {
  const t = await getExtracted("marketing");

  return {
    "mind-maps": {
      line: t("Any topic, drawn on one page"),
      name: t({
        description:
          "A tool's name in the menu: it makes a mind map from a topic or the visitor's notes, with no account.",
        message: "Mind map maker",
      }),
    },
    "short-lessons": {
      line: t("One question, explained as a short lesson"),
      name: t({
        description:
          "A tool's name in the menu: the visitor asks a question or sends a photo of a page and gets it explained.",
        message: "Ask a question",
      }),
    },
    "study-plan": {
      line: t("Type a goal and see the plan"),
      name: t({
        description: "A tool's name in the menu: it makes a study plan from the visitor's goal.",
        message: "Study plan maker",
      }),
    },
  };
}

export async function getToolGroupName(): Promise<string> {
  const t = await getExtracted("marketing");

  return t({
    description:
      "A group in the Features menu and the footer: tools a visitor can use right away, without an account.",
    message: "Tools",
  });
}
