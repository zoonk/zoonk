import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece, Prop } from "../poster-art";
import { getFreeQuestion, getMockScoreQuestion } from "./shared-questions";

export async function getMockExamsPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion, scoreQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
    getMockScoreQuestion(),
  ]);

  return {
    closing: goals["exam-prep"],
    description: t(
      "Take a timed mock exam and see how you did in each subject, which questions you missed and what to review. Start free.",
    ),
    hero: (
      <SplitHero
        lead={t("The real exam’s sections, its pace and its clock.")}
        scene={
          <Scene height={860} phone={690}>
            <Cast
              eager
              at={[390, -46, 200, 9]}
              layer={1}
              name="zu-think"
              phone={[220, -16, 140, 8]}
            />
            <Piece
              eager
              alt={t("A question in a timed mock exam, with its clock at the top.")}
              at={[150, 100, 410, 3]}
              layer={3}
              name="mock"
              phone={[50, 90, 310, 2]}
            />
            <Piece
              eager
              alt={t("A mock exam result with the overall score and a breakdown by subject.")}
              at={[0, 630, 300, -7]}
              cut={250}
              layer={4}
              name="mockResult"
              phone={[2, 500, 215, -7]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The Mock exams page's headline: a timed practice exam. <em> marks the part on its own line.",
          message: "Practice at <em>exam pace.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <HeroGoal example={goals["exam-prep"]} />
      </SplitHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Mock exams page, over a review of the learner's mistakes. <em> marks the part on its own line.",
          message: "Then go over <em>what you missed.</em>",
          values: { em },
        }),
        id: "review",
        lead: t("Review questions you missed and answers you marked as guesses."),
        scene: (
          <Scene height={800} phone={500}>
            <Piece
              alt={t("Questions to review after a mock exam, including a correct guess.")}
              at={[10, 110, 460, -2]}
              name="mockReview"
              phone={[14, 30, 312, -2]}
            />
            <Cast at={[420, 440, 260, 8]} layer={4} name="zu-kind" phone={[240, 345, 145, 8]} />
          </Scene>
        ),
        tone: "mint",
      },
      {
        headline: t.rich({
          description:
            "On the Mock exams page: mock exams are placed in the study plan. <em> marks the part on its own line.",
          message: "Already in <em>your plan.</em>",
          values: { em },
        }),
        id: "plan",
        lead: t("Mock exams come up between your lessons, so you see where you stand as you go."),
        scene: (
          <Scene height={740} phone={400}>
            <Piece
              alt={t("Today in an exam plan, partway through a stage, with a mock exam up next.")}
              at={[20, 140, 500, 3]}
              name="planMock"
              phone={[20, 40, 350, 3]}
            />
            <Prop at={[360, 390, 260, 8]} layer={4} name="history" phone={[230, 215, 150, 8]} />
          </Scene>
        ),
        tone: "peach",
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
    related: ["writing-feedback", "conversation-practice", "mistake-review", "challenges"],
    statement: t.rich({
      description:
        "The Mock exams page's problem, then what a mock exam is for. <back> marks the first part, drawn lighter.",
      message:
        "<back>The first time you sit the real exam</back> shouldn’t be the first time you see it.",
      values: { back },
    }),
    title: t("Mock exams timed like the real exam | Zoonk"),
  };
}
