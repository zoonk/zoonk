import { getAppLocale } from "@/i18n/locale";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage, stagePicture } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

/** The row with the rival and the questions' marks, from the question picture's top. */
const RIVAL_TOP = 74;

export async function getChallengesPage(): Promise<FeaturePageContent> {
  const [t, freeQuestion, locale] = await Promise.all([
    getExtracted("marketing"),
    getFreeQuestion(),
    getAppLocale(),
  ]);

  const question = stagePicture({ locale, name: "duelHeroQuestion" });
  const won = stagePicture({ locale, name: "duelHeroWon" });
  const height = Math.max(question.height, won.height);
  const rival = (height - question.height) / 2 + question.inset + RIVAL_TOP;

  const example = t({
    description:
      "The goal box's example on the Challenges page, after “I want to”: the plan its pictures come from, about light.",
    message: "understand how light works",
  });

  return {
    closing: example,
    description: t(
      "Every Zoonk plan has challenges along the way: questions against the Trickster on the lessons you just finished. Start free.",
    ),
    example,
    headline: t.rich({
      description:
        "The Challenges page's headline: a rival, the Trickster, to beat along the way. <em> marks the highlighted phrase.",
      message: "A rival <em>to beat.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: rival / height, side: "left", text: t("You and your rival") },
            { at: 0.4, side: "left", text: t("Questions on what you just learned") },
            {
              at: 0.5,
              side: "right",
              text: t({
                description: "[label] Duel title shown beside the challenge preview.",
                message: "Beat the Trickster",
              }),
            },
            { at: 0.82, side: "right", text: t("Brain Power for the win") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t(
                  "A challenge against the Trickster: what the double-slit experiment shows about light, with three answers.",
                )}
                key="question"
                name="duelHeroQuestion"
              />,
              <Plate
                alt={t(
                  "The challenge won: a stage of the plan complete, with its lessons, the Brain Power and the stage that comes next.",
                )}
                key="won"
                name="duelHeroWon"
              />,
            ]}
          </Pair>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("At the end of each stage."),
        label: t({
          description: "The word beside an idea's number: where challenges come in a study plan.",
          message: "Along the way",
        }),
        lead: t(
          "Your plan comes in short stages of about ten lessons. The Trickster waits at the end of each one and asks about its lessons.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "The last lessons of a stage in a plan about light, with the Trickster after them.",
            )}
            name="challengesPlan"
          />
        ),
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
    related: ["certificates", "spaced-review", "short-lessons"],
    statement: t.rich({
      description:
        "The Challenges page's statement: the pain, then what a challenge does. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Reading it once feels like knowing it.</b> The day it counts is the worst time to find out it isn’t. <b>A rival finds out first.</b>",
      values: { b },
    }),
    title: t("Challenges: find out if you learned it | Zoonk"),
  };
}
