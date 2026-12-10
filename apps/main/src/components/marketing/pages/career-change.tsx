import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";
import { SolutionHero } from "./solution-hero";

export async function getCareerChangePage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
    getFreeQuestion(),
  ]);

  return {
    art: null,
    beats: [
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a test-out's result.",
                  message:
                    "A test's result: the lessons of a part the learner already knew, skipped.",
                }),
                screen: "test-out",
              },
            ]}
          />
        ),
        body: t("A short test finds what you already know, and your plan skips it."),
        caption: t({
          description: "What an example shows: a test that skipped part of a plan.",
          message: "Lessons skipped",
        }),
        feature: "skip-what-you-know",
        headline: t("Do I have to start from zero?"),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a lesson with an SQL query and its result.",
                  message:
                    "A lesson screen with an SQL query that joins two tables, and the rows it returns.",
                }),
                screen: "lesson-sql",
              },
            ]}
          />
        ),
        body: t("Lessons show the work the job asks for, with real code and what it returns."),
        caption: t({
          description: "What an example shows: a lesson with code and its result.",
          message: "A lesson with a query",
        }),
        feature: "short-lessons",
        headline: t("Will I learn the real work?"),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a certificate's page.",
                  message:
                    "A certificate's page: who earned it, the certificate and the topics it covers.",
                }),
                screen: "certificate-course",
              },
            ]}
          />
        ),
        body: t("Finish a course and share a certificate of it, or add it to LinkedIn."),
        caption: t({
          description: "What an example shows: the page of a certificate for a course.",
          message: "A course certificate",
        }),
        feature: "certificates",
        headline: t("Can I show what I learned?"),
      },
    ],
    description: t(
      "Tell Zoonk the job you want. It builds a plan of what that job asks for, in order, skips what you already know and gives you a few short lessons at a time. Start free.",
    ),
    example: goals["career-change"],
    hero: <SolutionHero slug="career-change" />,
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
