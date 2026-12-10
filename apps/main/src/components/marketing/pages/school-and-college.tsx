import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { ExampleMindMap } from "../example-mind-map";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";
import { SolutionHero } from "./solution-hero";

export async function getSchoolAndCollegePage(): Promise<MarketingPageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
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
                    "Describes a picture of the app for screen readers: what Zoonk read from an attached file.",
                  message:
                    "What Zoonk read from a file of class notes: the goal, and the file the plan will follow.",
                }),
                screen: "understood-notes",
              },
            ]}
          />
        ),
        body: t("Attach your class notes or slides, and the plan follows them."),
        caption: t({
          description: "What an example shows: what Zoonk read from a file of class notes.",
          message: "Class notes, read",
        }),
        feature: "your-own-material",
        headline: t("Can the plan follow my own class?"),
      },
      {
        art: <ExampleMindMap id="percent" />,
        body: t("Each lesson and chapter comes with a map of how its ideas connect."),
        caption: t({
          description: "What an example mind map is about: a math topic.",
          message: "Math",
        }),
        feature: "mind-maps",
        headline: t("How do I review before the test?"),
        inset: "thin",
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a conversation with the study buddy.",
                  message:
                    "A learner asks why a percent change divides by where it started, and the buddy explains.",
                }),
                screen: "tutor-why",
              },
            ]}
          />
        ),
        body: t("Ask about the exercise you're on, and get an answer from your lesson."),
        caption: t({
          description:
            "What an example shows: a question to the study buddy about a lesson on percents.",
          message: "A question about percent change",
        }),
        feature: "personal-tutor",
        headline: t("What if I don't get it?"),
      },
    ],
    description: t(
      "Upload your class slides, notes or syllabus, and Zoonk builds a study plan from them: short lessons on what your exam covers, a few at a time. Start free.",
    ),
    example: goals["school-and-college"],
    hero: <SolutionHero slug="school-and-college" />,
    questions: [
      {
        answer: t(
          "PDF, Word and PowerPoint files, text files, photos, scanned pages, pasted text or a link to a page.",
        ),
        id: "what",
        question: t("What can I upload?"),
      },
      {
        answer: t(
          "Yes. High school, college and university courses all work, from your own material or from the subject's name.",
        ),
        id: "university",
        question: t("Does it work for university?"),
      },
      freeQuestion,
    ],
    related: [
      "your-own-material",
      "study-plan",
      "short-lessons",
      "mind-maps",
      "personal-tutor",
      "mistake-review",
      "spaced-review",
      "mock-exams",
      "study-reminders",
    ],
    title: t("School and college: a study plan from your class material | Zoonk"),
  };
}
