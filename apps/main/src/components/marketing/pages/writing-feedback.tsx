import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece, Prop } from "../poster-art";
import { EssayPage } from "./drawings";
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
    hero: (
      <SplitHero
        lead={t("Your own sentence, and how to make it stronger.")}
        scene={
          <Scene height={880} phone={590}>
            <EssayPage at={[20, 60, 430, -7]} phone={[6, 10, 240, -7]} />
            <Piece
              eager
              alt={t("A passage from an essay and a suggestion for how to back up the argument.")}
              at={[200, 310, 430, 3]}
              layer={3}
              name="writingResult"
              phone={[70, 180, 300, 3]}
            />
            <Prop eager at={[430, 40, 300, 6]} layer={4} name="drawing" phone={[235, 24, 160, 6]} />
          </Scene>
        }
        title={t.rich({
          description:
            "The Writing feedback page's headline: after each essay, the one thing to improve next. <em> marks the part on its own line.",
          message: "Know what <em>to fix next.</em>",
          values: { em },
        })}
        tone="peach"
      >
        <HeroGoal example={writing.goal} />
      </SplitHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Writing feedback page: an essay is scored by the exam's criteria. <em> marks the part on its own line.",
          message: "Scored by your <em>exam’s own criteria.</em>",
          values: { em },
        }),
        id: "criteria",
        lead: t("Each one with its level, a line from your essay and an example of a fix."),
        scene: (
          <Scene height={900} phone={640}>
            <Piece
              alt={t(
                "Two criteria with their levels, Structure (Good) and Language (Good), each with a comment, the learner’s sentence and an example.",
              )}
              at={[0, 100, 440, -3]}
              name="writingStructure"
              phone={[14, 30, 312, -2]}
            />
            <Cast at={[430, 590, 260, 7]} layer={4} name="zu-think" phone={[244, 500, 145, 7]} />
          </Scene>
        ),
        tone: "blue",
      },
      {
        headline: t.rich({
          description:
            "On the Writing feedback page: essays are placed among the lessons. <em> marks the part on its own line.",
          message: "Essays come <em>with your lessons.</em>",
          values: { em },
        }),
        id: "plan",
        lead: t("Between your lessons, write one and get your next step."),
        scene: (
          <Scene height={700} phone={420}>
            <Piece
              alt={t(
                "Today in an exam plan, partway through a stage, with an essay to write up next.",
              )}
              at={[20, 150, 500, 3]}
              name="planEssay"
              phone={[20, 40, 350, 3]}
            />
            <Prop
              at={[350, 340, 270, 8]}
              layer={4}
              name="creative-writing"
              phone={[222, 196, 155, 8]}
            />
          </Scene>
        ),
        tone: "sky",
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
    related: ["mock-exams", "conversation-practice", "personal-tutor", "mistake-review"],
    statement: t.rich({
      description:
        "The Writing feedback page's problem, then what we do. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>A grade doesn’t tell you what to change.</back> We read every essay and tell you.",
      values: { back },
    }),
    title: t("Writing feedback by your exam’s own criteria | Zoonk"),
  };
}
