import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion, getMockScoreQuestion } from "./shared-questions";

const VERDICT_AT = { net: 0.31, raw: 0.39 };

export async function getMockExamsPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion, scoreQuestion, { exam }] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
    getMockScoreQuestion(),
    getExampleSet(),
  ]);

  return {
    closing: goals["exam-prep"],
    description: t(
      "Take a timed mock exam and see how you did in each subject, which questions you missed and what to review. Start free.",
    ),
    example: goals["exam-prep"],
    headline: t.rich({
      description:
        "The Mock exams page's headline: a timed practice exam. <em> marks the highlighted phrase.",
      message: "Practice at <em>exam pace.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            {
              at: 0.12,
              side: "left",
              text:
                exam.mock?.wrongPenalty === 1
                  ? t("Here, each wrong answer cancels out a right one")
                  : t("Your overall result"),
            },
            {
              at: exam.mock?.wrongPenalty ? VERDICT_AT.net : VERDICT_AT.raw,
              side: "right",
              text: t("Your strongest part, and what to work on"),
            },
            { at: 0.82, side: "left", text: t("How you did in each subject") },
          ]}
          solo
        >
          <Plate
            alt={t("A mock exam result with the overall score and a breakdown by subject.")}
            name="mockHeroResult"
          />
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("Then go over what you missed."),
        label: t({
          description:
            "The word beside an idea's number: the questions to review after a mock exam.",
          message: "To review",
        }),
        lead: t("Review questions you missed and answers you marked as guesses."),
        scene: (
          <IdeaPlate
            alt={t("Questions to review after a mock exam, including a correct guess.")}
            name="mockReview"
          />
        ),
      },
      {
        headline: t("Already in your plan."),
        label: t({
          description: "The word beside an idea's number: mock exams placed in the study plan.",
          message: "Your plan",
        }),
        lead: t("Mock exams come up between your lessons, so you see where you stand as you go."),
        scene: (
          <IdeaPlate
            alt={t("Today in an exam plan, partway through a stage, with a mock exam up next.")}
            name="mockPlan"
          />
        ),
      },
    ],
    mood: "proud",
    questions: [
      scoreQuestion,
      {
        answer: t(
          "Any exam whose official format we can read: its sections, its questions and its time. If the format isn’t published, you can upload the exam’s guide.",
        ),
        id: "which",
        question: t("Which exams have mock exams?"),
      },
      freeQuestion,
    ],
    related: ["writing-feedback", "conversation-practice", "mistake-review"],
    statement: t.rich({
      description:
        "The Mock exams page's statement: the pain, then what a mock exam does. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>The first time you sit the real exam shouldn’t be the first time you see it.</b> Its sections, its pace and its clock all take getting used to. <b>A mock exam is that first time.</b>",
      values: { b },
    }),
    title: t("Mock exams timed like the real exam | Zoonk"),
  };
}
