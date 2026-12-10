import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getMockExamsPage(): Promise<MarketingPageContent> {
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
                "Describes a picture of the app for screen readers: a practice exam's result.",
              message:
                "A practice exam's result: the estimated score range, the answers, and a range for each part.",
            }),
            screen: "mock-result",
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
                    "Describes a picture of the app for screen readers: a practice exam's questions to review.",
                  message:
                    "A practice exam's questions to go over, each with the answer given and the right one.",
                }),
                screen: "mock-review",
              },
            ]}
          />
        ),
        body: t("Open any question to see your answer, the right one and why."),
        caption: t({
          description: "What an example shows: a practice exam's questions to review.",
          message: "Questions to review",
        }),
        headline: t("Go over every question after."),
      },
    ],
    caption: t({
      description: "What an example shows: a practice exam's result.",
      message: "Mock exam result",
    }),
    description: t(
      "Take mock exams timed like the real one and see an estimated score range, a range for each part and the questions to review. Start free.",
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
          "Any exam whose official format we can read: its sections, its questions and its time. If the format isn't published, you can upload the exam's guide.",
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
