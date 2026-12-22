import { back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { getFeatureNames } from "../marketing-names";
import { getCallIdea, getSpeechIdea, getWritingIdea } from "./hands-on-ideas";
import { InstrumentScene, OtherTools, SimulationsSection } from "./hands-on-tools";
import { getFreeQuestion } from "./shared-questions";

export async function getHandsOnPracticePage(): Promise<FeaturePageContent> {
  const [t, freeQuestion, names, speech, writing, calls] = await Promise.all([
    getExtracted("marketing"),
    getFreeQuestion(),
    getFeatureNames(),
    getSpeechIdea(),
    getWritingIdea(),
    getCallIdea(),
  ]);

  return {
    closing: t({
      description: "Example goal after “I want to”.",
      message: "practice public speaking",
    }),
    description: t(
      "Play the piano, practice public speaking, write a story, run an experiment or have a conversation. Every tool is part of your Zoonk lessons. Start free.",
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
        answer: t(
          "A hint shows you where to start. Ask for another if you need it, then try again.",
        ),
        id: "hints",
        question: t("What if I get stuck?"),
      },
      {
        answer: t(
          "The lesson picks the tool that fits what you’re learning: a piano for chords, a map for geography, a code editor for programming.",
        ),
        id: "which-tool",
        question: t("Which tools will I use?"),
      },
      freeQuestion,
    ],
    related: ["short-lessons", "conversation-practice", "personal-tutor", "writing-feedback"],
    statement: t.rich({
      description:
        "The Hands-on practice page's problem, then what lessons do. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>You don’t learn the piano by reading about it.</back> So your lesson hands you one.",
      values: { back },
    }),
    title: t("Hands-on practice in your lessons | Zoonk"),
  };
}
