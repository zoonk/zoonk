import { back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { getFeatureNames } from "../marketing-names";
import { getCallIdea, getInstrumentIdea, getSpeechIdea, getWritingIdea } from "./hands-on-ideas";
import { InstrumentScene, OtherTools, SimulationsSection } from "./hands-on-tools";
import { getFreeQuestion, getListeningQuestion, getShowMeName } from "./shared-questions";

export async function getHandsOnPracticePage(): Promise<FeaturePageContent> {
  const [t, freeQuestion, listeningQuestion, names, instrument, speech, writing, calls, showMe] =
    await Promise.all([
      getExtracted("marketing"),
      getFreeQuestion(),
      getListeningQuestion(),
      getFeatureNames(),
      getInstrumentIdea(),
      getSpeechIdea(),
      getWritingIdea(),
      getCallIdea(),
      getShowMeName(),
    ]);

  return {
    closing: t({
      description: "Example goal after “I want to”.",
      message: "practice public speaking",
    }),
    description: t(
      "Play your own guitar or piano and the lesson listens. Practice public speaking, write a story, run an experiment or have a conversation. Start free.",
    ),
    hero: (
      <CenterHero
        lead={t({
          description:
            "Under the Hands-on practice page's headline “Try it yourself”, over a piano the visitor can play.",
          message: "Play a chord, run an experiment or give a speech, right in the lesson.",
        })}
        scene={<InstrumentScene />}
        title={t.rich({
          description:
            "Headline about practicing what the lesson just taught. End with a short highlighted phrase that fits a phone.",
          message: "Try it <em>yourself.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <HeroGoal
          example={t({
            description: "Example goal after “I want to”.",
            message: "learn to play the piano",
          })}
        />
      </CenterHero>
    ),
    ideas: [
      { ...instrument, id: "instrument", tone: "sky" },
      { ...speech, id: "speech", tone: "mint" },
      {
        ...writing,
        id: "writing",
        link: { name: names["writing-feedback"].name, slug: "writing-feedback" },
        tone: "peach",
      },
      { id: "simulations", section: <SimulationsSection /> },
      {
        ...calls,
        id: "calls",
        link: { name: names["conversation-practice"].name, slug: "conversation-practice" },
        tone: "blue",
      },
      { id: "tools", section: <OtherTools /> },
    ],
    mood: "wow",
    questions: [
      {
        answer: t({
          description: "{button} is the name of a button in a lesson, such as “Show me”.",
          message:
            "Press “{button}” and the lesson does that step for you. Then you carry on with the next one.",
          values: { button: showMe },
        }),
        id: "stuck",
        question: t("What if I get stuck?"),
      },
      {
        answer: t(
          "The lesson picks the tool that fits what you’re learning: a piano for chords, a map for geography, a code editor for programming.",
        ),
        id: "which-tool",
        question: t("Which tools will I use?"),
      },
      {
        answer: t(
          "Guitar, bass, ukulele, mandolin, piano, accordion, violin, viola, cello, double bass, flute, piccolo, clarinet, oboe, bassoon, sax, trumpet, trombone, French horn and tuba. You can learn to sing, too.",
        ),
        id: "instruments",
        question: t("Which instruments can I learn?"),
      },
      listeningQuestion,
      freeQuestion,
    ],
    related: ["short-lessons", "conversation-practice", "personal-tutor", "writing-feedback"],
    statement: t.rich({
      description:
        "The Hands-on practice page's problem, then what lessons do. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>You don’t learn the piano by reading about it.</back> So in your lessons, you play.",
      values: { back },
    }),
    title: t("Hands-on practice in your lessons | Zoonk"),
  };
}
