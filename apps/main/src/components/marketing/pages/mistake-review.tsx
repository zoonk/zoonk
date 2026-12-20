import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getMistakeReviewPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["school-and-college"],
    description: t(
      "Every question you miss on Zoonk comes back on another day until you get it right, and your notebook shows what you fixed. Start free.",
    ),
    example: goals["exam-prep"],
    headline: t.rich({
      description:
        "The Mistake review page's headline: a question the learner gets wrong keeps coming back until they get it right. <em> marks the highlighted phrase.",
      message: "Every miss comes back <em>until it’s fixed.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.25, side: "left", text: t("A wrong answer, back on another day") },
            { at: 0.56, side: "left", text: t("Right this time") },
            { at: 0.36, side: "right", text: t("Fixed, in your notebook") },
            { at: 0.83, side: "right", text: t("Grouped by lesson") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t(
                  "A question on percent change, answered wrong before and right on a later day.",
                )}
                key="answered"
                name="mistakeHeroAnswered"
              />,
              <Plate
                alt={t("The mistakes notebook with three mistakes fixed in the same lesson.")}
                key="notebook"
                name="mistakeHeroNotebook"
              />,
            ]}
          </Pair>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("It comes back on another day."),
        label: t({
          description:
            "[idea-label] The word beside an idea's number: when a missed question returns.",
          message: "Later",
        }),
        lead: t(
          "Miss a question and it comes back when you start the next part of your plan, so you know the fix stuck.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "Today in a study plan, with mistakes from earlier days before the next lessons.",
            )}
            name="mistakePlan"
          />
        ),
      },
      {
        headline: t("What you missed in a mock exam."),
        label: t({
          description: "The word beside an idea's number: mistakes made in a mock exam.",
          message: "Mock exams",
        }),
        lead: t("Review questions you missed and answers you marked as guesses."),
        scene: (
          <IdeaPlate
            alt={t("Questions to review after a mock exam, including a correct guess.")}
            name="mistakeMockReview"
          />
        ),
      },
    ],
    mood: "proud",
    questions: [
      {
        answer: t("When you answer it right on a later day, so we know it stuck."),
        id: "fixed",
        question: t("When does a mistake count as fixed?"),
      },
      {
        answer: t("No. It’s saved when you check your answer, and it comes back on its own."),
        id: "save",
        question: t("Do I have to do anything to save a mistake?"),
      },
      freeQuestion,
    ],
    related: ["spaced-review", "personal-tutor", "mock-exams"],
    statement: t.rich({
      description:
        "The Mistake review page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>A wrong answer shows you exactly what to learn next.</b> Most of the time you see the right one and move on. <b>We bring it back until you get it.</b>",
      values: { b },
    }),
    title: t("Mistake review: wrong answers come back until fixed | Zoonk"),
  };
}
