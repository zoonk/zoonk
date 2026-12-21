import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getDrawingIdea() {
  const t = await getExtracted("marketing");

  return {
    headline: t("Draw a mug in three shapes."),
    label: t({
      description: "The subject of a lesson on drawing by hand.",
      message: "Freehand drawing",
    }),
    lead: t(
      "Sketch on the screen or take a photo of your drawing. Compare it with the example and see where the handle meets the mug.",
    ),
    scene: (
      <IdeaPlate
        name="practiceSketch"
        alt={t("A hand-drawn mug beside the lesson’s rectangle, oval and curved handle.")}
      />
    ),
  };
}

export async function getExperimentIdea() {
  const t = await getExtracted("marketing");

  return {
    headline: t("Which rod attracts the paper?"),
    label: t("Physics"),
    lead: t(
      "The fan moves the paper too. Turn it off, bring the rods closer and compare the two strips.",
    ),
    scene: (
      <IdeaPlate
        alt={t("An experiment with the fan off and two rods held close to strips of paper.")}
        name="practiceRods"
      />
    ),
  };
}

export async function getHandsOnPracticePage(): Promise<FeaturePageContent> {
  const [t, freeQuestion, experiment, drawing] = await Promise.all([
    getExtracted("marketing"),
    getFreeQuestion(),
    getExperimentIdea(),
    getDrawingIdea(),
  ]);

  return {
    closing: t({
      description: "Example goal after “I want to”.",
      message: "practice public speaking",
    }),
    description: t(
      "Run a physics experiment, find a country on a map or practice public speaking. Get hints and feedback on your work right in the lesson.",
    ),
    example: t({
      description: "Example goal after “I want to”.",
      message: "learn the geography of South America",
    }),
    headline: t.rich({
      description:
        "Headline about practicing what the lesson just taught. End with a short highlighted phrase that fits a phone.",
      message: "Try it <em>yourself.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage solo>
          <Plate alt={t("Brazil selected on a map of the Americas.")} name="practiceMap" />
        </Stage>
      </>
    ),
    ideas: [
      drawing,
      experiment,
      {
        headline: t("Try your request out loud."),
        label: t("Public speaking"),
        lead: t(
          "Record what you’d say to your team. See which words made it clear how someone could help.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "A recorded request with the last question underlined and its effect explained.",
            )}
            name="practiceSpeech"
          />
        ),
      },
    ],
    mood: "wow",
    questions: [
      {
        answer: t(
          "A hint shows you where to start. Ask for another if you need it, then try again.",
        ),
        id: "hints",
        question: t("What if I get stuck?"),
      },
      {
        answer: t(
          "It depends on the lesson. You might run code, play a chord on a keyboard or mark the words that support an argument.",
        ),
        id: "subjects",
        question: t("What else can I practice?"),
      },
      freeQuestion,
    ],
    related: ["short-lessons", "personal-tutor", "writing-feedback"],
    statement: t.rich({
      description:
        "The first and last sentences are in full ink, with the middle sentence lighter.",
      message:
        "<b>Could you find Brazil without the labels?</b> We show you what to look for along the coast. <b>Then you find it on the map.</b>",
      values: { b },
    }),
    title: t("Hands-on practice in your lessons | Zoonk"),
  };
}
