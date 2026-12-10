import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MistakeNotebook } from "../scenes/exam-scenes";
import { MistakeCauses, SavedMiss } from "../scenes/practice-scenes";

export async function getMistakeReviewPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <SavedMiss />,
    beats: [
      {
        art: <MistakeCauses />,
        body: t(
          "Didn't know it, misread it, fell for a trap, ran out of time or guessed. Each kind of miss gets its own practice: a gap is taught again first, and a trap asks you to find it before you answer.",
        ),
        headline: t("We work out why you missed it."),
      },
      {
        art: <MistakeNotebook />,
        body: t(
          "Your mistakes show up in your day as a short practice. A right answer on a later day fixes one, and it leaves your notebook.",
        ),
        headline: t("It comes back on its own, another day."),
      },
    ],
    description: t(
      "Zoonk saves every question you miss, works out why you missed it and brings it back another day until you get it right. Part of every study plan. Start free.",
    ),
    example: goals["exam-prep"],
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
    ],
    related: ["spaced-review", "mock-exams", "personal-tutor"],
    title: t("Mistake review: wrong answers come back until fixed | Zoonk"),
  };
}
