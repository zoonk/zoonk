import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { WeekScene } from "../scenes/day-scenes";
import { CareerPlan, PlacementResult } from "../scenes/plan-scenes";
import { CertificateScene } from "../scenes/proof-scenes";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";

export async function getCareerChangePage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();

  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  return {
    art: <CareerPlan />,
    beats: [
      {
        art: <PlacementResult />,
        body: t(
          "A short test at the start finds what you already know and skips it. Later, you can test out of any part of your plan.",
        ),
        feature: "skip-what-you-know",
        headline: t("Skip what you already know."),
      },
      {
        art: <WeekScene plan="career" />,
        body: t(
          "Lessons take a few minutes each. Do one on a busy day or several on a free one, and your plan goes on from there.",
        ),
        feature: "short-lessons",
        headline: t("One short lesson at a time, around the job you have."),
      },
      {
        art: <CertificateScene of="career" />,
        body: t(
          "Finish a course and you earn a certificate to share with a link or add to LinkedIn. It shows what you studied, and it isn't a degree or an official exam result.",
        ),
        feature: "certificates",
        headline: t("A certificate for each course you finish."),
      },
    ],
    description: t(
      "Tell Zoonk the job you want. It builds a plan of what that job asks for, in order, skips what you already know and gives you a few short lessons at a time. Start free.",
    ),
    example: goals["career-change"],
    questions: [
      {
        answer: t(
          "Any career you can study toward, such as data analysis, design, programming, marketing or nursing. Tell us the job and we build the plan around what it asks for.",
        ),
        id: "which-careers",
        question: t("Which careers can I plan for?"),
      },
      {
        answer: t(
          "We can't promise a job. We teach what the job asks for and show how far you've come. The applications and interviews are yours.",
        ),
        id: "job",
        question: t("Will this get me a job?"),
      },
      aiQuestion,
      freeQuestion,
    ],
    related: [
      "skip-what-you-know",
      "study-plan",
      "short-lessons",
      "personal-tutor",
      "your-own-material",
      "certificates",
      "spaced-review",
      "mistake-review",
      "challenges",
    ],
    title: t("Career change: a study plan for the job you want | Zoonk"),
  };
}
