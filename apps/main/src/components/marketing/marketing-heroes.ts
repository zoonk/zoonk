import { type MarketingSlug } from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";

/** `promise` is the page's line with the words people search for, which its share card shows. */
type MarketingHero = { promise: string };

/**
 * A page's line for its share card: the words people search for. Takes the locale, since the share
 * card can't read root params.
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
    "hands-on-practice": { promise: t("Hands-on practice in your lessons.") },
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
    "mistake-review": { promise: t("Review each mistake until it’s fixed.") },
    "mock-exams": { promise: t("Mock exams timed like the real one.") },
    "personal-tutor": {
      promise: t({
        description:
          "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
        message: "A personal tutor for the question you’re on.",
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
    "spaced-review": { promise: t("Spaced review, right before you’d forget.") },
    "study-plan": { promise: t("A study plan, a few lessons at a time.") },
    "study-reminders": { promise: t("Study reminders at the time you pick.") },
    trickster: { promise: t("A rival that asks about what you just learned.") },
    "writing-feedback": { promise: t("Writing feedback by your exam’s own criteria.") },
    "your-own-material": { promise: t("A study plan from your own material.") },
  };
}
