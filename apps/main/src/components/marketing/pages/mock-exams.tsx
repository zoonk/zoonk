import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MockResult, MockStart, PlanAfterMock } from "../scenes/mock-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getMockExamsPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <MockStart />,
    beats: [
      {
        art: <MockResult />,
        body: t(
          "Your estimated score is a range, with each section under it, and you see what's going well and what to review.",
        ),
        headline: t("A score range, and what it's made of."),
      },
      {
        art: <PlanAfterMock />,
        body: t(
          "What you missed comes sooner, and your wrong answers go to your notebook to practice. Where you clearly know a topic, we offer to skip its lessons.",
        ),
        headline: t("Your plan changes with the result."),
      },
    ],
    description: t(
      "Take a full practice exam with the real exam's sections and clock. Zoonk gives you an estimated score range, section by section, and moves what you missed sooner in your plan.",
    ),
    example: goals["exam-prep"],
    questions: [
      {
        answer: t(
          "No. It's our estimate from your answers, shown as a range. It isn't an official score.",
        ),
        id: "official",
        question: t("Is the estimated score official?"),
      },
      {
        answer: t(
          "Any exam whose official format we can read: its sections, its number of questions and its time. If the format isn't published, you can upload the exam's guide.",
        ),
        id: "which",
        question: t("Which exams have mock exams?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "writing-feedback", "study-plan"],
    title: t("Mock exams timed like the real exam | Zoonk"),
  };
}
