import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getWritingFeedbackPage(): Promise<FeaturePageContent> {
  const [t, { writing }, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleSet(),
    getFreeQuestion(),
  ]);

  return {
    closing: writing.goal,
    description: t(
      "Write your exam’s essay and get feedback by its criteria: what improved, what to work on next, quoted from your own text. Start free.",
    ),
    example: writing.goal,
    headline: t.rich({
      description:
        "The Writing feedback page's headline: after each essay, the one thing to improve next. <em> marks the highlighted word.",
      message: "Know what to fix <em>next.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.32, side: "left", text: t("The one thing to do next") },
            { at: 0.47, side: "left", text: t("Your own sentence, quoted") },
            { at: 0.08, side: "right", text: t("What you fixed since last time") },
            { at: 0.44, side: "right", text: t("How to fix it, with an example") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t("A passage from an essay and a suggestion for how to back up the argument.")}
                key="result"
                name="writingHeroResult"
              />,
              <Plate
                alt={t(
                  "Two criteria with their levels, Structure (Good) and Language (Good), each with a comment, the learner’s sentence and an example.",
                )}
                key="structure"
                name="writingHeroStructure"
              />,
            ]}
          </Pair>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("Scored by your exam’s own criteria."),
        label: t({
          description: "The word beside an idea's number: the exam's criteria for essays.",
          message: "Criteria",
        }),
        lead: t(
          "The criteria depend on the exam. In this example, see how to back up an argument with evidence.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "The Arguments and evidence criterion, rated Partial: a comment, the learner’s sentence and an example of how to back it up.",
            )}
            name="writingArguments"
          />
        ),
      },
      {
        headline: t("Essays come with your lessons."),
        label: t({
          description: "The word beside an idea's number: essays placed in the study plan.",
          message: "Your plan",
        }),
        lead: t("Between your lessons, write one and get your next step."),
        scene: (
          <IdeaPlate
            alt={t(
              "Today in an exam plan, partway through a stage, with an essay to write up next.",
            )}
            name="writingPlan"
          />
        ),
      },
    ],
    mood: "think",
    questions: [
      {
        answer: t(
          "Exams with a written part whose criteria we can read, from national exams to language exams.",
        ),
        id: "which",
        question: t("Which exams does it work for?"),
      },
      {
        answer: t(
          "No. It’s our estimate by the exam’s criteria, to show what to work on. It isn’t an official score.",
        ),
        id: "official",
        question: t("Is the score official?"),
      },
      {
        ...freeQuestion,
        answer: t("You don’t need a subscription for feedback on essays in your study plan."),
      },
    ],
    related: ["mock-exams", "conversation-practice", "personal-tutor"],
    statement: t.rich({
      description:
        "The Writing feedback page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>A grade doesn’t tell you what to change.</b> Without someone reading every essay, you write the next one the same way. <b>We read it and tell you.</b>",
      values: { b },
    }),
    title: t("Writing feedback by your exam’s own criteria | Zoonk"),
  };
}
