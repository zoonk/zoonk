import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getSkipWhatYouKnowPage(): Promise<MarketingPageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    art: (
      <PhoneScreens
        priority
        screens={[
          {
            alt: t({
              description:
                "Describes a picture of the app for screen readers: a level test's result.",
              message:
                "A level test's result: the level found, the lessons skipped and the first lesson left.",
            }),
            screen: "level-result",
          },
        ]}
      />
    ),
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
        body: t("Already know a later part of your plan? Take its test, and its lessons come off."),
        caption: t({
          description: "What an example shows: a test that skipped part of a plan.",
          message: "Lessons skipped",
        }),
        headline: t("Test out of a part you know."),
      },
    ],
    caption: t({
      description: "What an example shows: a language level test's result.",
      message: "A level test",
    }),
    description: t(
      "A short test at the start finds what you already know, and your plan skips it. Later, test out of any part you know. Start free.",
    ),
    example: goals["language-learning"],
    questions: [
      {
        answer: t("Yes. A short test finds your level, and your plan starts there."),
        id: "languages",
        question: t("Does it work for languages?"),
      },
      freeQuestion,
    ],
    related: ["study-plan", "mock-exams", "short-lessons"],
    title: t("Skip what you know: a short test finds your level | Zoonk"),
  };
}
