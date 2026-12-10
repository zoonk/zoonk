import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";
import { SolutionHero } from "./solution-hero";

export async function getLanguageLearningPage(): Promise<MarketingPageContent> {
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
                    "Describes a picture of the app for screen readers: a lesson with a short scene to answer.",
                  message: "A taxi driver asks where to go, with three replies to choose from.",
                }),
                screen: "lesson-dialogue",
              },
            ]}
          />
        ),
        body: t(
          "Lessons put you in the situations you'll be in and show what people there would say.",
        ),
        caption: t({
          description: "What an example shows: a scene in a language lesson.",
          message: "A scene in a taxi",
        }),
        feature: "short-lessons",
        headline: t("Will I sound natural?"),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a practice call before it starts.",
                  message:
                    "A practice call with a landlord: the situation and three things to get across.",
                }),
                screen: "call",
              },
            ]}
          />
        ),
        body: t("Talk out loud with a character before you have the conversation for real."),
        caption: t({
          description: "What an example shows: a practice call before it starts.",
          message: "A practice call",
        }),
        feature: "conversation-practice",
        headline: t("Can I practice speaking first?"),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a language certificate's page.",
                  message:
                    "A language certificate's page: the level finished and what the learner can do.",
                }),
                screen: "certificate-language",
              },
            ]}
          />
        ),
        body: t("Finish a level and get a certificate that names it, with what you can do."),
        caption: t({
          description: "What an example shows: the page of a certificate for a language level.",
          message: "A language certificate",
        }),
        feature: "certificates",
        headline: t("Can I show my level?"),
      },
    ],
    description: t(
      "Tell Zoonk why you're learning a language. It builds a plan around the situations you'll be in, with conversation practice out loud, pronunciation and reviews timed before you forget. Start free.",
    ),
    example: goals["language-learning"],
    hero: <SolutionHero slug="language-learning" />,
    questions: [
      {
        answer: t(
          "No. You can type in any conversation, and you choose what your plan practices: listening, speaking, writing and new words.",
        ),
        id: "out-loud",
        question: t("Do I have to speak out loud?"),
      },
      {
        answer: t(
          "No. A short test at the start finds your level, and you can test out of any part of your plan you already know.",
        ),
        id: "level",
        question: t("I'm not a beginner. Do I start from zero?"),
      },
      freeQuestion,
    ],
    related: [
      "conversation-practice",
      "skip-what-you-know",
      "mistake-review",
      "spaced-review",
      "short-lessons",
      "study-plan",
      "certificates",
      "study-reminders",
      "personal-tutor",
    ],
    title: t("Language learning for real conversations | Zoonk"),
  };
}
