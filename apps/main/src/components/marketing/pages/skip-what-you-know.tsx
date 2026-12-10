import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { CareerPlan, LevelResult, PlacementResult } from "../scenes/plan-scenes";

export async function getSkipWhatYouKnowPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <PlacementResult />,
    beats: [
      {
        art: <LevelResult />,
        body: t(
          "For a language, a level test places you on the CEFR scale, from A1 to C2, and your plan starts there.",
        ),
        headline: t("A level test puts you where you are."),
      },
      {
        art: <CareerPlan />,
        body: t(
          "Any part of your plan can be skipped with a short test. Pass it and you move past it.",
        ),
        headline: t("Test out of any part, any time."),
      },
    ],
    description: t(
      "A short test at the start of your Zoonk plan finds what you already know and skips it, and you can test out of any part of your plan later. Start free.",
    ),
    example: goals["career-change"],
    questions: [
      {
        answer: t("Yes. The test at the start and testing out of a part are in every plan."),
        id: "free",
        question: t("Is the short test free?"),
      },
      {
        answer: t(
          "Yes. A level test places you from A1 to C2, and your plan starts at your level.",
        ),
        id: "language",
        question: t("Does it work for languages?"),
      },
    ],
    related: ["study-plan", "mock-exams", "short-lessons"],
    title: t("Skip what you know: a short test finds your level | Zoonk"),
  };
}
