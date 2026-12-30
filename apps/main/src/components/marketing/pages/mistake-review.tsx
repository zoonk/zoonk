import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece } from "../poster-art";
import { Hops, Mark } from "./drawings";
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
    hero: (
      <CenterHero
        scene={
          <Scene height={740} phone={570} width={1440}>
            <Mark at={[130, 210, 170, -8]} kind="miss" phone={[26, 40, 84, -8]} />
            <Hops at={[230, 10, 840, 0]} phone={null} />
            <Piece
              eager
              alt={t(
                "A question on percent change, answered wrong before and right on a later day.",
              )}
              at={[420, 200, 400, -3]}
              layer={3}
              name="lessonMistake"
              phone={[60, 100, 310, -3]}
            />
            <Piece
              eager
              alt={t("The mistakes notebook with three mistakes fixed in the same lesson.")}
              at={[920, 130, 400, 4]}
              layer={3}
              name="notebook"
              phone={null}
            />
            <Mark at={[1230, 80, 150, 8]} kind="right" layer={5} phone={[290, 66, 84, 8]} />
            <Cast
              eager
              at={[190, 440, 280, -6]}
              layer={4}
              name="zu-proud"
              phone={[0, 402, 150, -6]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The Mistake review page's headline: a question the learner gets wrong keeps coming back until they get it right. <em> marks the part on its own line.",
          message: "Every miss comes back <em>until it’s fixed.</em>",
          values: { em },
        })}
        tone="violet"
      >
        <HeroGoal example={goals["exam-prep"]} />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Mistake review page: when a missed question returns. <em> marks the part on its own line.",
          message: "It comes back <em>on another day.</em>",
          values: { em },
        }),
        id: "later",
        lead: t(
          "Once ten are waiting, your plan asks them again, never more than ten a day, so you know the fix stuck.",
        ),
        scene: (
          <Scene height={820} phone={560}>
            <Piece
              alt={t(
                "A study plan, with mistakes from earlier days to practice beside the next lessons.",
              )}
              at={[10, 110, 440, 3]}
              name="planMistakes"
              phone={[14, 30, 312, 2]}
            />
            <Cast at={[440, 430, 260, 7]} layer={4} name="beep-wow" phone={[246, 410, 140, 7]} />
          </Scene>
        ),
        tone: "sky",
      },
      {
        headline: t.rich({
          description:
            "On the Mistake review page: a mock exam's mistakes come back too. <em> marks the part on its own line.",
          message: "Mock exam <em>mistakes too.</em>",
          values: { em },
        }),
        id: "mock",
        lead: t("Review questions you missed and answers you marked as guesses."),
        scene: (
          <Scene height={760} phone={470}>
            <Piece
              alt={t("Questions to review after a mock exam, including a correct guess.")}
              at={[20, 110, 460, -3]}
              name="mockReview"
              phone={[14, 30, 312, -2]}
            />
            <Cast at={[400, 500, 230, 8]} layer={4} name="zu-think" phone={[244, 320, 140, 8]} />
          </Scene>
        ),
        tone: "blue",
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
        answer: t(
          "No. It’s saved when you check your answer or finish a practice call, and it comes back on its own.",
        ),
        id: "save",
        question: t("Do I have to do anything to save a mistake?"),
      },
      freeQuestion,
    ],
    related: ["spaced-review", "personal-tutor", "mock-exams", "trickster"],
    statement: t.rich({
      description:
        "The Mistake review page's problem, then what we do. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>Most of the time, you see the right answer and move on.</back> We bring the question back until you get it.",
      values: { back },
    }),
    title: t("Mistake review: wrong answers come back until fixed | Zoonk"),
  };
}
