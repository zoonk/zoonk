import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MistakeNotebook } from "../scenes/exam-scenes";
import { SlipAndRule } from "../scenes/language-scenes";
import { MistakeCauses, SavedMiss } from "../scenes/practice-scenes";
import { ThreePapers } from "../scenes/sticks-pains";

export async function getMistakeReviewPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ThreePapers />,
    beats: [
      {
        art: <SavedMiss />,
        body: t(
          "The question, your answer and the right one go into your notebook with a one-line reason. There's nothing to copy down.",
        ),
        fix: t("A miss is saved the moment it happens."),
        pain: t("I get it wrong, read the answer and move on."),
      },
      {
        art: <MistakeCauses />,
        body: t(
          "Didn't know it, misread it, fell for a trap, ran out of time or guessed. Each kind of miss gets its own practice: a gap is taught again first, and a trap asks you to find it before you answer.",
        ),
        fix: t("We work out why you missed it."),
        pain: t("I don't know why I keep missing these."),
      },
      {
        art: <MistakeNotebook />,
        body: t(
          "Your mistakes show up in your day as a short practice. A right answer on a later day fixes one, and it leaves your notebook.",
        ),
        fix: t("It comes back on its own, another day."),
        pain: t("I'll review it later. I never do."),
      },
      {
        art: <SlipAndRule />,
        body: t(
          "When your slips share a rule, we name the rule, show it and build practice around it. A typo is set aside as a typo.",
        ),
        fix: t("In a language, we find the pattern."),
        link: { label: t("How language learning works"), slug: "language-learning" },
        pain: t("My mistakes are always the same grammar."),
      },
    ],
    description: t(
      "Zoonk saves every question you miss, works out why you missed it and brings it back another day until you get it right. Part of every study plan. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "We save each question you miss, work out why you missed it and bring it back another day. It leaves your notebook only when you answer it right.",
    ),
    pain: t("I keep making the same mistake."),
    promise: t("Review each mistake until it's fixed."),
    questions: [
      {
        answer: t(
          "When you answer it right on a later day. The same day doesn't count, because we want to know it stuck.",
        ),
        id: "fixed",
        question: t("When does a mistake count as fixed?"),
      },
      {
        answer: t(
          "Yes: wrong answers in lessons, in practice and on practice exams all go to your notebook.",
        ),
        id: "every",
        question: t("Does every wrong answer get saved?"),
      },
      {
        answer: t(
          "No. It's saved when you check your answer, and it comes back in your day on its own. You can also open your notebook and practice whenever you want.",
        ),
        id: "effort",
        question: t("Do I have to do anything to save a mistake?"),
      },
      {
        answer: t("Yes. It's part of every plan."),
        id: "free",
        question: t("Is mistake review free?"),
      },
    ],
    siblings: {
      slugs: [
        "exam-prep",
        "language-learning",
        "spaced-review",
        "mock-exams",
        "personal-tutor",
        "study-plan",
      ],
      title: t("Where your mistakes come from, and where they go"),
    },
    title: t("Mistake review: wrong answers come back until fixed | Zoonk"),
  };
}
