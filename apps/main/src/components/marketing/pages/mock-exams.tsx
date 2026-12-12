import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getMockExamsPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["exam-prep"],
    description: t(
      "Take mock exams timed like the real one and see an estimated score range, a range for each part and the questions to review. Start free.",
    ),
    example: goals["exam-prep"],
    headline: t.rich({
      description:
        "The Mock exams page's headline: a practice exam like the real one, taken before the real one. <em> marks the highlighted phrase.",
      message: "The real exam, <em>before the real exam.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.12, side: "left", text: t("Your estimated score, as a range") },
            { at: 0.42, side: "right", text: t("Your strongest part, and what to work on") },
            { at: 0.6, side: "left", text: t("Every answer counted") },
            { at: 0.86, side: "right", text: t("A range for each part") },
          ]}
          solo
        >
          <Plate
            alt={t(
              "A mock exam's result: an estimated score range, the strongest part and the one to work on, the answers, and a range for each part.",
            )}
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
        lead: t("Every question you got wrong waits in one list, to practice whenever you like."),
        scene: (
          <IdeaPlate
            alt={t("A mock exam's questions to review, each one a question you got wrong.")}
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
            alt={t("Today's lessons in an exam plan, with a mock exam after them.")}
            name="mockPlan"
          />
        ),
      },
    ],
    mood: "proud",
    questions: [
      {
        answer: t(
          "No. It's our estimate from your answers, shown as a range. It isn't an official score.",
        ),
        id: "official",
        question: t("Is the estimated score official?"),
      },
      {
        answer: t(
          "Any exam whose official format we can read: its sections, its questions and its time. If the format isn't published, you can upload the exam's guide.",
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
        "<b>The first time you sit the real exam shouldn't be the first time you see it.</b> Its sections, its pace and its clock all take getting used to. <b>A mock exam is that first time.</b>",
      values: { b },
    }),
    title: t("Mock exams timed like the real exam | Zoonk"),
  };
}
