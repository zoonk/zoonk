import { Scene, back } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece } from "../poster-art";
import { LessonTrack } from "./drawings";
import { getFreeQuestion } from "./shared-questions";

async function TrackSection() {
  const t = await getExtracted("marketing");

  return (
    <Field tone="sky">
      <div className="st-wrap st-room-top">
        <Headline>
          {t.rich({
            description:
              "On the Challenges page, over a row of lessons that ends at the Trickster, the rival. <em> marks the part on its own line.",
            message: "A few short lessons. <em>Then the duel.</em>",
            values: { em },
          })}
        </Headline>
        <LessonTrack />
      </div>
    </Field>
  );
}

export async function getChallengesPage(): Promise<FeaturePageContent> {
  const [t, freeQuestion] = await Promise.all([getExtracted("marketing"), getFreeQuestion()]);

  const example = t({
    description:
      "The goal box's example on the Challenges page, after “I want to”: the plan its pictures come from, about light.",
    message: "understand how light works",
  });

  return {
    closing: example,
    closingTitle: t.rich({
      description:
        "The Challenges page's last line, over the goal box: a playful invitation to face the rival. <em> marks the part on its own line.",
      message: "Ready <em>to play?</em>",
      values: { em },
    }),
    description: t(
      "Every Zoonk plan has challenges along the way: questions against the Trickster on the lessons you just finished. Start free.",
    ),
    hero: (
      <SplitHero
        lead={t("After a few lessons it turns up and asks about what you just learned.")}
        scene={
          <Scene height={960} phone={440}>
            <Cast eager at={[-30, 130, 740, 3]} name="trickster-smug" phone={[5, 10, 380, 3]} />
          </Scene>
        }
        size="giant"
        title={t.rich({
          description:
            "The Challenges page's headline; the Trickster is the rival a learner beats. <em> marks the part on its own line.",
          message: "Beat the <em>Trickster.</em>",
          values: { em },
        })}
        tone="violet"
      >
        <HeroGoal example={example} />
      </SplitHero>
    ),
    ideas: [
      { id: "track", section: <TrackSection /> },
      {
        headline: t.rich({
          description:
            "On the Challenges page: the rival hides behind a shield that right answers break. <em> marks the part on its own line.",
          message: "Get it right, <em>crack the shield.</em>",
          values: { em },
        }),
        id: "duel",
        lead: t("Each right answer breaks a piece of it. A miss shows you what to look at again."),
        scene: (
          <Scene height={840} phone={560}>
            <Piece
              alt={t(
                "A challenge against the Trickster: what the double-slit experiment shows about light, with three answers.",
              )}
              at={[20, 90, 390, -4]}
              name="duel"
              phone={[14, 30, 290, -4]}
            />
            <Cast
              at={[290, 340, 390, 5]}
              layer={3}
              name="trickster-defeated"
              phone={[140, 250, 250, 5]}
            />
            <Cast at={[-50, 500, 260, -6]} layer={4} name="zu-think" phone={[-6, 330, 160, -6]} />
          </Scene>
        ),
        tone: "violet",
      },
      {
        headline: t.rich({
          description:
            "On the Challenges page: beating the rival completes that stage of the plan. <em> marks the part on its own line.",
          message: "Win, and the <em>stage is yours.</em>",
          values: { em },
        }),
        id: "win",
        lead: t(
          "Lose, and nothing is locked. Your plan goes on, and you can try again whenever you like.",
        ),
        scene: (
          <Scene height={820} phone={540}>
            <Piece
              alt={t(
                "The challenge won: a stage of the plan complete, with its lessons and the Brain Power it earned.",
              )}
              at={[80, 100, 440, 2]}
              name="duelWon"
              phone={[30, 30, 330, 2]}
            />
            <Cast at={[380, 490, 270, 8]} layer={4} name="zu-cheer" phone={[252, 425, 128, 8]} />
          </Scene>
        ),
        tone: "peach",
      },
    ],
    mood: "cheer",
    questions: [
      {
        answer: t("At the end of each stage of your plan, after the lessons it asks about."),
        id: "when",
        question: t("When is there a challenge?"),
      },
      {
        answer: t(
          "Your plan goes on, and nothing is locked. Take the challenge again whenever you like.",
        ),
        id: "lose",
        question: t("What if I lose?"),
      },
      {
        answer: t("Someone who’d like you to lose. You’ll meet them in your first challenge."),
        id: "rival",
        question: t("Who is the rival?"),
      },
      freeQuestion,
    ],
    related: ["certificates", "short-lessons", "mock-exams", "spaced-review"],
    statement: t.rich({
      description:
        "The Challenges page's problem, then what a challenge does. <back> marks the first sentence, drawn lighter.",
      message: "<back>Reading it once feels like knowing it.</back> A rival finds out if you do.",
      values: { back },
    }),
    title: t("Challenges: find out if you learned it | Zoonk"),
  };
}
