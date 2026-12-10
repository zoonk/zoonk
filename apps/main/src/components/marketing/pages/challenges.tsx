import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { TryDemo } from "../demo-action";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getChallengesPage(): Promise<MarketingPageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    action: (
      <TryDemo
        label={t({
          description:
            "Opens a short example challenge against the Trickster that a visitor can play.",
          message: "Try a challenge",
        })}
        screen="duel"
      />
    ),
    art: (
      <PhoneScreens
        priority
        screens={[
          {
            alt: t({
              description:
                "Describes a picture of the app for screen readers: a challenge against the Trickster.",
              message:
                "A challenge against the Trickster: a question about light, with three answers.",
            }),
            screen: "duel",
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
                    "Describes a picture of the app for screen readers: a won challenge.",
                  message:
                    "A won challenge: the Trickster beaten, the Brain Power earned and a win added.",
                }),
                screen: "duel-won",
              },
            ]}
          />
        ),
        body: t(
          "Beat the Trickster and earn Brain Power and a win. Lose, and keep what you earned.",
        ),
        caption: t({
          description: "What an example shows: the screen after winning a challenge.",
          message: "A win",
        }),
        headline: t("Win, and earn your prize."),
      },
    ],
    caption: t({
      description: "What an example shows: a challenge against a rival called the Trickster.",
      message: "A challenge",
    }),
    description: t(
      "Every Zoonk plan has challenges along the way: a few questions against the Trickster on what you just learned. Start free.",
    ),
    example: goals["learn-anything"],
    questions: [
      {
        answer: t(
          "Along your plan, after a few lessons, and a bigger one at the end of each part.",
        ),
        id: "when",
        question: t("When is there a challenge?"),
      },
      {
        answer: t("Someone who'd like you to lose. You'll meet them in your first challenge."),
        id: "rival",
        question: t("Who is the rival?"),
      },
      freeQuestion,
    ],
    related: ["spaced-review", "certificates", "study-plan"],
    title: t("Challenges: find out if you learned it | Zoonk"),
  };
}
