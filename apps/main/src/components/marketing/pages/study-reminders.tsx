import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getStudyRemindersPage(): Promise<MarketingPageContent> {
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
                "Describes a picture of the app for screen readers: the study reminders screen.",
              message: "The reminders screen: email reminders on, at 7:00 in the evening.",
            }),
            screen: "reminders",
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
                  message: "A study plan's next lessons, the first one ready to start.",
                }),
                screen: "plan-exam-0",
              },
            ]}
          />
        ),
        body: t("The reminder takes you straight back to the lesson you're on."),
        caption: t({
          description: "What an example shows: the next lessons in a study plan.",
          message: "Your next lesson",
        }),
        headline: t("Your next lesson, waiting."),
      },
    ],
    caption: t({
      description: "What an example shows: the screen where a learner sets their reminders.",
      message: "Reminder settings",
    }),
    description: t(
      "Pick a time and Zoonk reminds you to study, with your next lesson ready to open. Start free.",
    ),
    example: goals["exam-prep"],
    questions: [
      {
        answer: t(
          "By email for now. The iPhone and Android apps, coming soon, will bring notifications.",
        ),
        id: "phone",
        question: t("Do you send notifications to my phone?"),
      },
      {
        answer: t("At the time you pick. Turn them off whenever you like."),
        id: "when",
        question: t("When do reminders come?"),
      },
      freeQuestion,
    ],
    related: ["study-plan", "short-lessons", "spaced-review"],
    title: t("Study reminders: an email at the time you pick | Zoonk"),
  };
}
