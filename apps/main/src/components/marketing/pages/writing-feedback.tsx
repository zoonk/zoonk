import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleExam } from "@/lib/public/examples/exams";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getWritingFeedbackPage(): Promise<FeaturePageContent> {
  const [t, locale, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  const exam = getExampleExam({ firstGoal: goals["exam-prep"], locale, part: "essay" });

  return {
    closing: exam.goal,
    description: t(
      "Write your exam's essay and get feedback by its criteria: what improved, what to work on next, quoted from your own text. Start free.",
    ),
    example: exam.goal,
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
            { at: 0.16, side: "left", text: t("What you fixed since last time") },
            { at: 0.47, side: "left", text: t("The one thing to do next") },
            { at: 0.66, side: "left", text: t("Your own sentence, quoted") },
            { at: 0.5, side: "right", text: t("How to fix it, with an example") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t(
                  "An essay's result: the next step, quoted from the essay, and a level for each criterion.",
                )}
                key="result"
                name="writingHeroResult"
              />,
              <Plate
                alt={t(
                  "One criterion's comment: say where the essay is going, with the learner's sentence and an example.",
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
        headline: t("Scored by your exam's own criteria."),
        label: t({
          description: "The word beside an idea's number: the exam's criteria for essays.",
          message: "Criteria",
        }),
        lead: t(
          "Your essay is read the way your exam reads it, criterion by criterion, from your own sentences.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "The comment on arguments and evidence: back up the answer to the objection, with the learner's sentence.",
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
        lead: t("After a few lessons, write one and get your next step."),
        scene: (
          <IdeaPlate
            alt={t("Today's lessons in an exam plan, with an essay to write after them.")}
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
          "No. It's our estimate by the exam's criteria, to show what to work on. It isn't an official score.",
        ),
        id: "official",
        question: t("Is the score official?"),
      },
      freeQuestion,
    ],
    related: ["mock-exams", "conversation-practice", "personal-tutor"],
    statement: t.rich({
      description:
        "The Writing feedback page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>A grade doesn't tell you what to change.</b> Without someone reading every essay, you write the next one the same way. <b>We read it and tell you.</b>",
      values: { b },
    }),
    title: t("Writing feedback by your exam's own criteria | Zoonk"),
  };
}
