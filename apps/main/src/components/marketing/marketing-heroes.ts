import { type MarketingSlug } from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";

/**
 * A page's line for its share card: the words people search for. Takes the locale, since the share
 * card can't read root params.
 */
export async function getMarketingHeroes(locale: string): Promise<Record<MarketingSlug, string>> {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return {
    "career-change": t({
      description: "The Career change page's headline, as a visitor changing careers would ask it.",
      message: "Career change: what do I need to learn?",
    }),
    certificates: t("Certificates for each course and level you finish."),
    "conversation-practice": t("Conversation practice, out loud, before the real one."),
    "exam-prep": t({
      description: "The Exam prep page's headline, as a visitor studying for an exam would ask it.",
      message: "Exam prep: where do I even start?",
    }),
    "grow-your-business": t({
      description: "The Grow your business page's headline, as a business owner would ask it.",
      message: "Grow your business: what should I learn first?",
    }),
    "hands-on-practice": t("Hands-on practice in your lessons."),
    "language-learning": t({
      description:
        "The Language learning page's headline, as a visitor learning a language would ask it.",
      message: "Language learning: when will I actually speak?",
    }),
    "learn-anything": t({
      description:
        "The page's headline for learning any subject, as a curious visitor would ask it.",
      message: "Learn any subject: where do I begin?",
    }),
    "mind-maps": t({
      description:
        "The Mind map maker page's headline, over the box where a visitor types a topic or adds their notes to get a mind map.",
      message: "Make a mind map of any topic.",
    }),
    "mistake-review": t("Review each mistake until it’s fixed."),
    "mock-exams": t("Mock exams timed like the real one."),
    "personal-page": t({
      description:
        "The Personal page page's line on its share card: a page about the visitor, for other people to open.",
      message: "Your own page: show what you can do.",
    }),
    "personal-tutor": t({
      description:
        "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
      message: "A personal tutor for the question you’re on.",
    }),
    "school-and-college": t({
      description: "The School and college page's headline, as a student would ask it.",
      message: "School and college: how do I keep up?",
    }),
    "short-lessons": t({
      description:
        "The Ask a question page's headline, over the box where a visitor types a question or adds a photo of a page; the answer is a short lesson.",
      message: "Any question, explained in a short lesson.",
    }),
    "skip-what-you-know": t("Skip what you know with a short test."),
    "spaced-review": t("Spaced review, right before you’d forget."),
    "study-plan": t("A study plan, a few lessons at a time."),
    "study-reminders": t("Study reminders at the time you pick."),
    trickster: t("A rival that asks about what you just learned."),
    "writing-feedback": t("Writing feedback by your exam’s own criteria."),
    "your-own-material": t("A study plan from your own material."),
  };
}
