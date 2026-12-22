import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece, Prop } from "../poster-art";
import { MemoryCurve } from "./drawings";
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
    hero: (
      <CenterHero
        clip
        scene={
          <Scene height={620} phone={440} width={1440}>
            <MemoryCurve at={[0, 110, 1440]} phone={[0, 120, 900]} />
            <Piece
              eager
              alt={t("A review question from an earlier lesson: a shirt’s price after a 10% rise.")}
              at={[500, 220, 330, -3]}
              layer={3}
              name="lessonReview"
              phone={[24, 190, 230, -3]}
            />
            <Cast
              eager
              at={[1010, 230, 290, 7]}
              layer={4}
              name="zu-happy"
              phone={[240, 220, 150, 7]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The Spaced review page's headline: what you learned comes back just before you'd forget it. <em> marks the part on its own line.",
          message: "Reviewed right before <em>you’d forget.</em>",
          values: { em },
        })}
        tone="peach"
      >
        <HeroGoal example={goals["exam-prep"]} />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Spaced review page: something missed comes back sooner. <em> marks the part on its own line.",
          message: "Sooner <em>when you miss it.</em>",
          values: { em },
        }),
        id: "timing",
        lead: t(
          "Get it right and it comes back later each time. Miss it and it comes back sooner.",
        ),
        scene: (
          <Scene height={820} phone={540}>
            <Piece
              alt={t("Today’s lessons in a study plan, with a short review in among them.")}
              at={[45, 110, 430, 3]}
              name="planExam"
              phone={[14, 30, 312, 2]}
            />
            <Prop at={[465, 440, 250, 7]} layer={4} name="psychology" phone={[246, 410, 145, 7]} />
          </Scene>
        ),
        tone: "sky",
      },
      {
        headline: t.rich({
          description:
            "On the Spaced review page: words and grammar of a language come back too. <em> marks the part on its own line.",
          message: "Words and <em>grammar too.</em>",
          values: { em },
        }),
        id: "languages",
        lead: t("Learning a language? The words and grammar you learned come back the same way."),
        scene: (
          <Scene height={720} phone={460}>
            <Piece
              alt={t("A taxi driver asks where to go, and you build the reply from word tiles.")}
              at={[60, 120, 470, -3]}
              cut={310}
              name="lessonDialogue"
              phone={[30, 30, 330, -2]}
            />
            <Cast at={[390, 390, 260, 8]} layer={4} name="zu-wow" phone={[230, 280, 155, 8]} />
          </Scene>
        ),
        tone: "mint",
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
    related: ["mistake-review", "study-plan", "mind-maps", "challenges"],
    statement: t.rich({
      description:
        "The Spaced review page's problem, then what we do. <back> marks the first sentence, drawn lighter.",
      message: "<back>Learn it once and it fades.</back> We bring it back.",
      values: { back },
    }),
    title: t("Spaced review: remember what you learn | Zoonk"),
  };
}
