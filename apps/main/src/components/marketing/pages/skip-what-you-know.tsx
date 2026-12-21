import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { Cast, Piece, Scene, back } from "../poster";
import { em } from "../poster-field";
import { CenterHero, HeroGoal } from "../poster-hero";
import { KnownSteps } from "./drawings";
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
    hero: (
      <CenterHero
        clip
        lead={t("A short test finds what you already know, and your plan starts right after it.")}
        scene={
          <Scene height={590} phone={340} width={1440}>
            <KnownSteps at={[20, 100, 1400]} phone={[-30, 90, 560]} />
            <Cast eager at={[805, 6, 230, 4]} layer={4} name="zu-cheer" phone={[270, 20, 122, 4]} />
          </Scene>
        }
        title={t.rich({
          description:
            "The Skip what you know page's headline. <em> marks the part on its own line.",
          message: "Don’t study <em>what you know.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <HeroGoal example={goals["language-learning"]} />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Skip what you know page: a short test finds the learner's level. <em> marks the part on its own line.",
          message: "A short test <em>finds your level.</em>",
          values: { em },
        }),
        id: "level",
        lead: t("What you already know comes off your plan before you start."),
        scene: (
          <Scene height={760} phone={470}>
            <Piece
              alt={t(
                "A language level result: a level for reading and for listening, the lessons it skips and the lesson you start with.",
              )}
              at={[10, 110, 460, 3]}
              name="level"
              phone={[14, 30, 312, 2]}
            />
            <Cast at={[430, 420, 260, 7]} layer={4} name="zu-think" phone={[246, 325, 140, 7]} />
          </Scene>
        ),
        tone: "mint",
      },
      {
        headline: t.rich({
          description:
            "On the Skip what you know page: later on, a test skips a part of the plan. <em> marks the part on its own line.",
          message: "Test out of <em>a part you know.</em>",
          values: { em },
        }),
        id: "later",
        lead: t("Already know a later part of your plan? Take its test, and its lessons come off."),
        scene: (
          <Scene height={740} phone={430}>
            <Piece
              alt={t("A test passed, and the lessons it lets the plan skip.")}
              at={[60, 150, 500, -4]}
              name="testOut"
              phone={[20, 40, 350, -4]}
            />
            <Cast at={[330, 390, 290, 7]} layer={4} name="zu-proud" phone={[215, 220, 170, 7]} />
          </Scene>
        ),
        tone: "violet",
      },
      {
        headline: t.rich({
          description:
            "On the Skip what you know page: the plan starts with what the learner doesn't know yet. <em> marks the part on its own line.",
          message: "Start on <em>what’s new to you.</em>",
          values: { em },
        }),
        id: "plan",
        lead: t("Your first lessons are the ones you don’t know yet, and the next ones follow."),
        scene: (
          <Scene height={820} phone={540}>
            <Piece
              alt={t("Today’s lessons in a language plan that starts at the learner’s level.")}
              at={[10, 110, 440, 3]}
              name="planLanguage"
              phone={[14, 30, 312, 2]}
            />
            <Cast at={[440, 430, 260, 7]} layer={4} name="zu-happy" phone={[246, 410, 140, 7]} />
          </Scene>
        ),
        tone: "peach",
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
    related: ["study-plan", "your-own-material", "spaced-review", "certificates"],
    statement: t.rich({
      description:
        "The Skip what you know page's problem, then what we do. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>Starting at lesson one wastes the time you have.</back> We start where you are.",
      values: { back },
    }),
    title: t("Skip what you know: a short test finds your level | Zoonk"),
  };
}
