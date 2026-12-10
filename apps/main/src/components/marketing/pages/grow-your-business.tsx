import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";
import { SolutionHero } from "./solution-hero";

export async function getGrowYourBusinessPage(): Promise<MarketingPageContent> {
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
                    "Describes a picture of the app for screen readers: a lesson screen with a chart.",
                  message:
                    "A lesson screen with a bar chart of where a business's first customers came from.",
                }),
                screen: "lesson-customers",
              },
            ]}
          />
        ),
        body: t("Each lesson is one step, with examples from businesses like yours."),
        caption: t({
          description: "What an example shows: a lesson about a business's first customers.",
          message: "A lesson on first customers",
        }),
        feature: "short-lessons",
        headline: t("Where do my first customers come from?"),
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
                    "A learner asks how to find their first customers for a home bakery, and the buddy answers.",
                }),
                screen: "tutor-customers",
              },
            ]}
          />
        ),
        body: t("Ask about your own business, and get an answer that fits it."),
        caption: t({
          description: "What an example shows: a question to the study buddy about a business.",
          message: "A question about your business",
        }),
        feature: "personal-tutor",
        headline: t("What if my business is different?"),
      },
      {
        art: (
          <PhoneScreens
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
        body: t("Pick a time, and a reminder brings you back to the lesson you're on."),
        caption: t({
          description: "What an example shows: the screen where a learner sets their reminders.",
          message: "Reminder settings",
        }),
        feature: "study-reminders",
        headline: t("When will I find the time?"),
      },
    ],
    description: t(
      "Tell Zoonk your next step, like your first customers or a bigger audience. It builds a plan of short lessons on what that step takes. Start free.",
    ),
    example: goals["grow-your-business"],
    hero: <SolutionHero slug="grow-your-business" />,
    questions: [
      {
        answer: t(
          "Finding customers, building an audience, selling, pricing, writing for your website, running the numbers. Tell us your next step and the plan follows it.",
        ),
        id: "what",
        question: t("What can I learn?"),
      },
      {
        answer: t(
          "No one can promise that, and we don't. We teach what's behind it, like finding customers, making an offer and selling. What you do with them is yours.",
        ),
        id: "customers",
        question: t("Will this get me customers?"),
      },
      freeQuestion,
    ],
    related: [
      "study-plan",
      "short-lessons",
      "personal-tutor",
      "your-own-material",
      "study-reminders",
      "spaced-review",
      "mind-maps",
      "mistake-review",
      "challenges",
    ],
    title: t("Grow your business: learn what your next step takes | Zoonk"),
  };
}
