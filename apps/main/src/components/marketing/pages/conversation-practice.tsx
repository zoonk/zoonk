import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getConversationPracticePage(): Promise<MarketingPageContent> {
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
                "Describes a picture of the app for screen readers: a practice call before it starts.",
              message:
                "A practice call with a landlord: the situation and three things to get across.",
            }),
            screen: "call",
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
                    "Describes a picture of the app for screen readers: a practice call's feedback.",
                  message: "After the call: the goals reached and the phrases said well.",
                }),
                screen: "call-feedback",
              },
            ]}
          />
        ),
        body: t("After each call, see what went well and what to say next time."),
        caption: t({
          description: "What an example shows: feedback after a practice call.",
          message: "After the call",
        }),
        headline: t("Feedback on what you said."),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: an IELTS speaking practice's result.",
                  message:
                    "An IELTS speaking practice's result: an estimated band for each criterion.",
                }),
                screen: "call-speaking-task",
              },
            ]}
          />
        ),
        body: t("Practice an exam's speaking test and get an estimated band for each criterion."),
        caption: t({
          description: "What an example shows: an exam's speaking test practice.",
          message: "IELTS speaking",
        }),
        headline: t("Your exam's speaking test, too."),
      },
    ],
    caption: t({
      description: "What an example shows: a practice call before it starts.",
      message: "A practice call",
    }),
    description: t(
      "Talk out loud with a character in the situations you'll be in, and get feedback on what you said. Start free.",
    ),
    example: goals["language-learning"],
    questions: [
      {
        answer: t(
          "The language you're learning, in the situations your plan covers. Tell us the country, and calls follow how people speak there.",
        ),
        id: "languages",
        question: t("Which languages can I practice?"),
      },
      {
        answer: t("Yes. You can type in any conversation."),
        id: "type",
        question: t("Can I type instead of speaking?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "spaced-review", "certificates"],
    title: t("Conversation practice out loud, before the real one | Zoonk"),
  };
}
