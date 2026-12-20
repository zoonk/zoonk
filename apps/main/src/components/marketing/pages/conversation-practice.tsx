import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getConversationPracticePage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["language-learning"],
    description: t(
      "Talk out loud with a character in the situations you’ll be in, and get feedback on what you said. Start free.",
    ),
    example: goals["language-learning"],
    headline: t.rich({
      description:
        "The Conversation practice page's headline: practice speaking a language out loud before the real conversation. <em> marks the highlighted word.",
      message: "Say it out loud <em>first.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.49, side: "left", text: t("A situation you’ll be in") },
            { at: 0.66, side: "left", text: t("Who you’ll talk to") },
            { at: 0.64, side: "right", text: t("What you said") },
            { at: 0.85, side: "right", text: t("A better way to say it") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t(
                  "A practice call about renting a flat, with the landlord’s name and the situation.",
                )}
                key="call"
                name="callHeroCall"
              />,
              <Plate
                alt={t(
                  "After the call: each mistake, with what you said and a better way to say it.",
                )}
                key="feedback"
                name="callHeroFeedback"
              />,
            ]}
          </Pair>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("Your exam’s speaking tasks too."),
        label: t({
          description: "The word beside an idea's number: language exams with a speaking part.",
          message: "Exams",
        }),
        lead: t(
          "Practice speaking tasks like those on the IELTS and see your estimated band for each criterion.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "A speaking task’s result by criterion: fluency, vocabulary, grammar and pronunciation, each with an estimated band.",
            )}
            name="callSpeakingTask"
          />
        ),
      },
      {
        headline: t("Calls come with your lessons."),
        label: t({
          description: "The word beside an idea's number: practice calls placed in the study plan.",
          message: "Your plan",
        }),
        lead: t("After a few lessons on a situation, a call puts them to use."),
        scene: (
          <IdeaPlate
            alt={t("Today’s language lessons, with a practice call after them.")}
            name="callPlan"
          />
        ),
      },
    ],
    mood: "cheer",
    questions: [
      {
        answer: t("Yes. You can type in any conversation."),
        id: "type",
        question: t("Can I type instead of speaking?"),
      },
      {
        answer: t(
          "English, Spanish, French, Japanese and more. Tell us where you’ll use the language. You could ask about rent in London or give a taxi driver directions in Mexico City.",
        ),
        id: "languages",
        question: t("Which languages can I practice?"),
      },
      freeQuestion,
    ],
    related: ["writing-feedback", "spaced-review", "certificates"],
    statement: t.rich({
      description:
        "The Conversation practice page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Speaking is the part most people never practice.</b> In a real conversation, you have a moment to answer, out loud. <b>Practice that moment here first.</b>",
      values: { b },
    }),
    title: t("Conversation practice out loud, before the real one | Zoonk"),
  };
}
