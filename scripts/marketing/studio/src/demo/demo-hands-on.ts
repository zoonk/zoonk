import "server-only";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory } from "./demo-exam-lesson";
import strokes from "./mug-strokes.json";

export async function getSpeechLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");
  const quote = t("Can someone test it with me today?");

  const transcript = t({
    description:
      "A team member speaking in a meeting. The placeholder is their final question asking for help testing the form.",
    message: "Customers keep missing the last step. I’ve made a shorter form. {question}",
    values: { question: quote },
  });

  const explanation = t(
    "You say what you need help with and when. Someone can volunteer right away.",
  );

  const prompt = t("Try your request out loud.");
  const title = t("Public speaking");

  const situation = t(
    "Record what you’d say to your team. See which words made it clear how someone could help.",
  );

  return {
    steps: [
      {
        content: {
          check: { explanation: quote, kind: "explore" },
          fields: { sample: transcript, situation },
          practice: {
            bridge: { text: situation, title },
            hints: [{ text: explanation }, { text: quote }],
          },
          prompt,
          template: "speak",
        },
        kind: "activity",
        readings: { feedback: { explanation, kind: "strength", quote }, kind: "speak", transcript },
      },
    ],
    title,
    tutor: { deeper: explanation, example: transcript, simpler: quote },
  };
}

export async function getSketchLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");

  const title = t({
    description: "The subject of a lesson on drawing by hand.",
    message: "Freehand drawing",
  });

  const prompt = t("Draw a mug in three shapes.");
  const comparison = t("Compare the two mugs.");
  const explanation = t("An oval on top of a rectangle with a curved handle on the right.");
  const point = t("Both ends of the handle touch the mug.");
  const { fields } = activityContentFixtures.sketch;

  return {
    steps: [
      {
        content: {
          check: { explanation, kind: "explore" },
          fields: {
            ...fields,
            comparison,
            construction: { ...fields.construction, alt: explanation },
            reference: { ...fields.reference, alt: prompt },
          },
          practice: {
            bridge: { text: prompt, title },
            hints: [{ text: explanation }, { text: point }],
          },
          prompt,
          template: "sketch",
        },
        kind: "activity",
        optionPictures: {
          construction: {
            alt: explanation,
            height: 480,
            id: "mug",
            url: "/marketing/mug-shapes.svg",
            width: 480,
          },
        },
        readings: {
          assessment: { points: [point], right: true, subject: "drawing" },
          kind: "sketch",
          strokes,
        },
      },
    ],
    title,
    tutor: { deeper: point, example: explanation, simpler: prompt },
  };
}

export async function getStoryLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");

  const title = t({
    description: "The subject of a lesson on writing stories.",
    message: "Creative writing",
  });

  const quote = t({
    description:
      "The last sentence of a story opening a learner wrote: a lighthouse keeper sees a light at sea. It leaves the reader with a question.",
    message: "Someone out there was signaling my name.",
  });

  const text = t({
    description:
      "A story's first lines, written by a learner in a lesson. The placeholder is their last sentence.",
    message: "I had climbed down for more oil when the window turned white. {ending}",
    values: { ending: quote },
  });

  const situation = t(
    "A lighthouse keeper sees a light out at sea, where no ship should be. Make a reader want the next line.",
  );

  const explanation = t(
    "Who is signaling, and how do they know the name? The reader has to read on.",
  );

  const hint = t("Start in the middle of the action, not with the weather.");
  const prompt = t("Write the first lines of the story.");

  return {
    steps: [
      {
        content: {
          check: { explanation, kind: "explore" },
          fields: {
            parts: [
              {
                id: "opening",
                label: t({
                  description: "Over the box where a learner writes how a story begins.",
                  message: "Your opening",
                }),
                sample: t("The light blinked twice. I hadn’t seen a ship in eleven years."),
              },
            ],
            situation,
          },
          practice: {
            bridge: { text: situation, title },
            hints: [{ text: hint }, { text: explanation }],
          },
          prompt,
          template: "shortWriting",
        },
        kind: "activity",
        readings: {
          feedback: { explanation, kind: "strength", quote },
          kind: "shortWriting",
          parts: [{ id: "opening", text }],
        },
      },
    ],
    title,
    tutor: { deeper: explanation, example: quote, simpler: hint },
  };
}
