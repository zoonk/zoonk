import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate, Said, Scene, Stem } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getSkipWhatYouKnowPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["exam-prep"],
    description: t(
      "A short test at the start finds what you already know, and your plan skips it. Later, test out of any part you know. Start free.",
    ),
    example: goals["language-learning"],
    headline: t.rich({
      description:
        "The Skip what you know page's headline. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "Don’t study what <em>you know.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.4, side: "left", text: t("Your level in each skill") },
            { at: 0.53, side: "right", text: t("What you already know, skipped") },
            { at: 0.66, side: "left", text: t("Where you start") },
          ]}
          solo
        >
          <Scene>
            <Said lead={t("I want to")} words={goals["language-learning"]} />
            <Stem center />
            <Plate
              alt={t(
                "A language level result: a level for reading and for listening, the lessons it skips and the lesson you start with.",
              )}
              name="skipLevel"
            />
          </Scene>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("Test out of a part you know."),
        label: t({
          description:
            "[idea-label] The word beside an idea's number: testing out of part of a plan later on.",
          message: "Later",
        }),
        lead: t("Already know a later part of your plan? Take its test, and its lessons come off."),
        scene: (
          <IdeaPlate
            alt={t("A test passed, and the lessons it lets the plan skip.")}
            name="skipTestOut"
          />
        ),
      },
      {
        headline: t("Start on what’s new to you."),
        label: t({
          description: "The word beside an idea's number: the learner's plan after the test.",
          message: "Your plan",
        }),
        lead: t("Your first lessons are the ones you don’t know yet, and the next ones follow."),
        scene: (
          <IdeaPlate
            alt={t("Today’s lessons in a language plan that starts at the learner’s level.")}
            name="skipPlan"
          />
        ),
      },
    ],
    mood: "proud",
    questions: [
      {
        answer: t("Yes. A short test finds your level, and your plan starts there."),
        id: "languages",
        question: t("Does it work for languages?"),
      },
      {
        answer: t("Take its test whenever you like. Pass it and its lessons come off your plan."),
        id: "later",
        question: t("What if I already know a later part?"),
      },
      freeQuestion,
    ],
    related: ["study-plan", "your-own-material", "spaced-review"],
    statement: t.rich({
      description:
        "The Skip what you know page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Starting at lesson one wastes the time you have.</b> You’d sit through what you know before you reach what you don’t. <b>We start where you are.</b>",
      values: { b },
    }),
    title: t("Skip what you know: a short test finds your level | Zoonk"),
  };
}
