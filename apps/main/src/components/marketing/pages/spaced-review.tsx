import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getSpacedReviewPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["learn-anything"],
    description: t(
      "Zoonk brings back what you learned right before you’d forget it, with short reviews between your lessons. Start free.",
    ),
    example: goals["exam-prep"],
    headline: t.rich({
      description:
        "The Spaced review page's headline: what you learned comes back just before you'd forget it. <em> marks the highlighted phrase.",
      message: "Reviewed right before <em>you’d forget.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.81, side: "left", text: t("A review among your lessons") },
            { at: 0.3, side: "right", text: t("On something you learned before") },
            { at: 0.68, side: "right", text: t("Answer it from memory") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t("Today’s lessons in an exam prep plan, with a review among them.")}
                key="plan"
                name="reviewHeroPlan"
              />,
              <Plate
                alt={t(
                  "A review question from an earlier lesson: a shirt’s price after a 10% rise.",
                )}
                key="question"
                name="reviewHeroQuestion"
              />,
            ]}
          </Pair>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("Sooner when you miss it."),
        label: t({
          description: "The word beside an idea's number: how often something comes back.",
          message: "Timing",
        }),
        lead: t(
          "Get it right and it comes back later each time. Miss it and it comes back sooner.",
        ),
        scene: (
          <IdeaPlate
            alt={t("Today’s lessons in a study plan, with a short review in among them.")}
            name="reviewPlan"
          />
        ),
      },
      {
        headline: t("Words and grammar too."),
        label: t({
          description: "The word beside an idea's number: spaced review in a language plan.",
          message: "Languages",
        }),
        lead: t("Learning a language? The words and grammar you learned come back the same way."),
        scene: (
          <IdeaPlate
            alt={t("A taxi driver asks where to go, and you build the reply from word tiles.")}
            name="reviewDialogue"
          />
        ),
      },
    ],
    mood: "happy",
    questions: [
      {
        answer: t("Later each time you get it right, and sooner when you miss it."),
        id: "often",
        question: t("How often does something come back?"),
      },
      {
        answer: t("No. Reviews are already in your plan, among your lessons."),
        id: "schedule",
        question: t("Do I have to plan my reviews?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "study-plan", "mind-maps"],
    statement: t.rich({
      description:
        "The Spaced review page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Most of what you learn this week is gone by next month.</b> Not because you didn’t learn it, but because nothing brought it back. <b>We bring it back.</b>",
      values: { b },
    }),
    title: t("Spaced review: remember what you learn | Zoonk"),
  };
}
