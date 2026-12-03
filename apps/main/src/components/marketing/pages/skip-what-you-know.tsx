import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ChapterOneAgain } from "../scenes/every-day-pains";
import { PlanAfterMock } from "../scenes/mock-scenes";
import { CareerPlan, LevelResult, PlacementResult } from "../scenes/plan-scenes";

export async function getSkipWhatYouKnowPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ChapterOneAgain />,
    beats: [
      {
        art: <PlacementResult />,
        body: t(
          "Answer a few questions at the start and we skip the parts you already know, so your first lesson is something new.",
        ),
        fix: t("A short test at the start."),
        pain: t("I already know half of this."),
      },
      {
        art: <LevelResult />,
        body: t(
          "For a language, a level test places you on the CEFR scale, from A1 to C2, and your plan starts there.",
        ),
        fix: t("A level test puts you where you are."),
        link: { label: t("How language learning works"), slug: "language-learning" },
        pain: t("I'm not a beginner in this language."),
      },
      {
        art: <CareerPlan />,
        body: t(
          "Any part of your plan can be skipped with a short test. Pass it and you move past it.",
        ),
        fix: t("Test out of any part, any time."),
        link: { label: t("How a career plan works"), slug: "career-change" },
        pain: t("I learned this at work. Do I have to do the lessons?"),
      },
      {
        art: <PlanAfterMock />,
        body: t(
          "After a practice exam, the topics you clearly know get an offer to skip their lessons.",
        ),
        fix: t("A practice exam offers to skip what you know."),
        link: { label: t("How mock exams work"), slug: "mock-exams" },
        pain: t("I ace a practice test, then study the same thing again."),
      },
    ],
    description: t(
      "A short test at the start of your Zoonk plan finds what you already know and skips it, and you can test out of any part of your plan later. Start free.",
    ),
    example: goals["career-change"],
    lead: t(
      "A short test at the start finds what you already know and skips it. Later, you can test out of any part of your plan.",
    ),
    pain: t("Every course makes me start from chapter one."),
    promise: t("Skip what you know with a short test."),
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
    siblings: {
      slugs: ["career-change", "language-learning", "study-plan", "mock-exams", "short-lessons"],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What skipping works with",
      }),
    },
    title: t("Skip what you know: a short test finds your level | Zoonk"),
  };
}
