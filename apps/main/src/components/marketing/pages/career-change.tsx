import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MissedDay } from "../scenes/day-scenes";
import { CareerPlan, PlacementResult } from "../scenes/plan-scenes";
import { CertificateScene } from "../scenes/proof-scenes";
import { CareerHeap } from "../scenes/solution-pains";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getCareerChangePage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted(),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  const lessons = getFreePlanLimits().lessonsPer30Days ?? 0;

  return {
    art: <CareerHeap />,
    beats: [
      {
        art: <CareerPlan />,
        body: t(
          "Your plan puts the skills the job asks for in the order you'll need them, each split into short lessons and sized to the time you have each day.",
        ),
        fix: t("One list, in the order the job needs it."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("Every course says it's the one to start with."),
      },
      {
        art: <PlacementResult />,
        body: t(
          "A short test at the start finds what you already know and skips it. Later, you can test out of any part of your plan.",
        ),
        fix: t("Skip what you already know."),
        link: { label: t("How the short test works"), slug: "skip-what-you-know" },
        pain: t("I already know some of this. I don't want to start over."),
      },
      {
        art: <MissedDay />,
        body: t(
          "Pick the minutes you have each day. Lessons take a few minutes each, and a missed day moves what's left forward instead of piling up.",
        ),
        fix: t("A few minutes a day, around the job you have."),
        link: { label: t("How short lessons work"), slug: "short-lessons" },
        pain: t("I have a job. I can't study for hours."),
      },
      {
        art: <CertificateScene />,
        body: t(
          "Finish a course and you earn a certificate to share with a link or add to LinkedIn. It shows what you studied, and it isn't a degree or an official exam result.",
        ),
        fix: t("A certificate for each course you finish."),
        link: { label: t("How certificates work"), slug: "certificates" },
        pain: t("I need something to show for it."),
      },
    ],
    description: t(
      "Tell Zoonk the job you want. It builds a plan of the skills that job asks for, in order, skips what you already know and fits your study around the time you have. Start free.",
    ),
    example: goals["career-change"],
    lead: t(
      "Tell us the job you want. We lay out the skills it asks for in the order you need them, and a short test skips what you already know.",
    ),
    pain: t("I want a new career. I don't know what to study first."),
    promise: t("Career change: the skills the job asks for, in order."),
    questions: [
      {
        answer: t(
          "Any career you can study toward, such as data analysis, design, programming, marketing or nursing. Tell us the job and we build the plan around the skills it asks for.",
        ),
        id: "which-careers",
        question: t("Which careers can I plan for?"),
      },
      {
        answer: t(
          "We can't promise a job. Zoonk teaches the skills the job asks for and shows how far you've come. The applications and interviews are yours.",
        ),
        id: "job",
        question: t("Will this get me a job?"),
      },
      {
        answer: t(
          "You start free, no account needed, and a free account gives you {count} lessons a month. Opening your certificates comes with a subscription.",
          { count: String(lessons) },
        ),
        id: "free",
        pricing: true,
        question: t("Is it free?"),
      },
      aiQuestion,
    ],
    siblings: {
      slugs: [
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
      title: t("Everything your career plan comes with"),
    },
    title: t("Career change: a study plan for the job you want | Zoonk"),
  };
}
