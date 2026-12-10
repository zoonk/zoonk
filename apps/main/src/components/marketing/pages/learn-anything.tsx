import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { ExampleMindMap } from "../example-mind-map";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";
import { SolutionHero } from "./solution-hero";

export async function getLearnAnythingPage(): Promise<MarketingPageContent> {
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
                    "Describes a picture of the app for screen readers: a question in a short lesson.",
                  message: "A short lesson's question: is light a wave or a particle?",
                }),
                screen: "lesson-light",
              },
            ]}
          />
        ),
        body: t("Each lesson takes a few minutes and starts from what you'd wonder."),
        caption: t({
          description: "What an example shows: a question in a short lesson about light.",
          message: "A lesson on light",
        }),
        feature: "short-lessons",
        headline: t("Will I get lost in the details?"),
      },
      {
        art: <ExampleMindMap id="atom" />,
        body: t("Each lesson and chapter comes with a map of how its ideas connect."),
        caption: t({
          description: "What an example mind map is about: a science topic.",
          message: "Physics",
        }),
        feature: "mind-maps",
        headline: t("How does it all fit together?"),
        inset: "thin",
      },
      {
        art: (
          <PhoneScreens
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
        body: t("Challenges along the way check what you learned, against a rival."),
        caption: t({
          description: "What an example shows: a challenge against a rival called the Trickster.",
          message: "A challenge",
        }),
        feature: "challenges",
        headline: t("How do I know it stuck?"),
      },
    ],
    description: t(
      "Tell Zoonk what you're curious about. You get a course from scratch in lessons of a few minutes, with mind maps and challenges along the way. Start free.",
    ),
    example: goals["learn-anything"],
    hero: <SolutionHero slug="learn-anything" />,
    questions: [
      {
        answer: t(
          "Anything you can learn by reading and practicing: science, history, art, music theory, how money works, and much more.",
        ),
        id: "what",
        question: t("What can I learn?"),
      },
      {
        answer: t(
          "As much as you like. Each lesson takes a few minutes, and one is enough for a day.",
        ),
        id: "time",
        question: t("How much time does it take?"),
      },
      aiQuestion,
      freeQuestion,
    ],
    related: [
      "short-lessons",
      "mind-maps",
      "challenges",
      "personal-tutor",
      "study-plan",
      "spaced-review",
      "mistake-review",
      "certificates",
      "study-reminders",
    ],
    title: t("Learn anything: a course from scratch, a few minutes at a time | Zoonk"),
  };
}
