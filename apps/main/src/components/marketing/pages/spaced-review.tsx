import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getSpacedReviewPage(): Promise<MarketingPageContent> {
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
              description: "Describes a picture of the app for screen readers: a review question.",
              message: "A review question from an earlier lesson on percents.",
            }),
            screen: "review-question",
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
                    "Describes a picture of the app for screen readers: a study plan's next lessons.",
                  message: "A study plan's next lessons, with a short review among them.",
                }),
                screen: "plan-exam-0",
              },
            ]}
          />
        ),
        body: t("Reviews sit between your lessons, so there's nothing extra to plan."),
        caption: t({
          description:
            "What an example shows: the next lessons in a study plan, a review among them.",
          message: "A review in your plan",
        }),
        headline: t("Reviews come with your lessons."),
      },
    ],
    caption: t({
      description: "What an example shows: a question from an earlier lesson in a review.",
      message: "A review question",
    }),
    description: t(
      "Zoonk brings back what you learned right before you'd forget it, with short reviews between your lessons. Start free.",
    ),
    example: goals["exam-prep"],
    questions: [
      {
        answer: t("Later each time you get it right, and sooner when you miss it."),
        id: "often",
        question: t("How often does something come back?"),
      },
      {
        answer: t("Yes. Words and grammar come back the same way."),
        id: "languages",
        question: t("Does it work for languages?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "study-plan", "short-lessons"],
    title: t("Spaced review: remember what you learn | Zoonk"),
  };
}
