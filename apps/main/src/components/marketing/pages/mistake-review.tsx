import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { TryDemo } from "../demo-action";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getMistakeReviewPage(): Promise<MarketingPageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    action: (
      <TryDemo
        label={t({
          description: "Opens a short example lesson a visitor can try.",
          message: "Try a question",
        })}
        screen="mistake-try"
      />
    ),
    art: (
      <PhoneScreens
        priority
        screens={[
          {
            alt: t("A question from an earlier lesson, back again and answered right this time."),
            screen: "mistake",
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
                    "Describes a picture of the app for screen readers: the mistakes notebook.",
                  message:
                    "The mistakes notebook on what was fixed: three questions answered right on a later day.",
                }),
                screen: "notebook",
              },
            ]}
          />
        ),
        body: t("Each one you get right on a later day moves to Fixed."),
        caption: t({
          description: "What an example shows: the notebook where mistakes are kept.",
          message: "Mistakes notebook",
        }),
        headline: t("See what you fixed."),
      },
    ],
    caption: t({
      description: "What an example shows: a missed question coming back.",
      message: "A mistake, back again",
    }),
    description: t(
      "Every question you miss on Zoonk comes back on another day until you get it right, and your notebook shows what you fixed. Start free.",
    ),
    example: goals["exam-prep"],
    questions: [
      {
        answer: t("When you answer it right on a later day, so we know it stuck."),
        id: "fixed",
        question: t("When does a mistake count as fixed?"),
      },
      {
        answer: t("No. It's saved when you check your answer, and it comes back on its own."),
        id: "save",
        question: t("Do I have to do anything to save a mistake?"),
      },
      freeQuestion,
    ],
    related: ["spaced-review", "mock-exams", "personal-tutor"],
    title: t("Mistake review: wrong answers come back until fixed | Zoonk"),
  };
}
