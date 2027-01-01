import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { getFeatureNames } from "../marketing-names";
import { getCallIdea, getDrawingIdea, getSpeechIdea, getWritingIdea } from "./hands-on-ideas";
import { InstrumentSection, LessonScene, SubjectsWall } from "./hands-on-tools";
import { getFreeQuestion, getListeningQuestion } from "./shared-questions";
import "@/components/public/public-play.css";

export async function getHandsOnPracticePage(): Promise<FeaturePageContent> {
  const [t, freeQuestion, listeningQuestion, names, goals, speech, writing, drawing, calls] =
    await Promise.all([
      getExtracted("marketing"),
      getFreeQuestion(),
      getListeningQuestion(),
      getFeatureNames(),
      getExampleGoals(),
      getSpeechIdea(),
      getWritingIdea(),
      getDrawingIdea(),
      getCallIdea(),
    ]);

  return {
    closing: t({
      description: "Example goal after “I want to”.",
      message: "practice public speaking",
    }),
    description: t(
      "See how things work on a drawing that moves, then move it yourself. Play your own guitar or piano, practice public speaking, write a story or have a conversation. Start free.",
    ),
    hero: (
      <CenterHero
        lead={t({
          description:
            "Under the Hands-on practice page's headline “Try it yourself”, over a drawing from a lesson on tides that the visitor can press and move.",
          message:
            "Lessons show you how things work, then let you move them. Start with the tides.",
        })}
        scene={<LessonScene />}
        title={t.rich({
          description:
            "Headline about practicing what the lesson just taught. End with a short highlighted phrase that fits a phone.",
          message: "Try it <em>yourself.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <HeroGoal example={goals["learn-anything"]} />
      </CenterHero>
    ),
    ideas: [
      { id: "subjects", section: <SubjectsWall /> },
      { id: "instrument", section: <InstrumentSection /> },
      { ...speech, id: "speech", tone: "mint" },
      {
        ...writing,
        id: "writing",
        link: { name: names["writing-feedback"].name, slug: "writing-feedback" },
        tone: "peach",
      },
      { ...drawing, id: "drawing", tone: "violet" },
      {
        ...calls,
        id: "calls",
        link: { name: names["conversation-practice"].name, slug: "conversation-practice" },
        tone: "blue",
      },
    ],
    mood: "wow",
    questions: [
      {
        answer: t(
          "The lesson tells you what to change, and you try again as often as you like. You can also ask your personal tutor.",
        ),
        id: "hints",
        question: t("What if I get stuck?"),
      },
      {
        answer: t(
          "Most lessons teach one idea on a drawing you press and move. Some things you learn only by doing them, so in those lessons you play an instrument, write code, write a text or talk out loud.",
        ),
        id: "what",
        question: t("What will I do in a lesson?"),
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
        "The Hands-on practice page: how a page and a video teach, then what lessons do. <back> marks the first sentence, drawn lighter.",
      message: "<back>A page tells you. A video shows you.</back> In a lesson, you make it happen.",
      values: { back },
    }),
    title: t("Hands-on practice in your lessons | Zoonk"),
  };
}
