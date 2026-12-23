import "server-only";
import { sceneLabels, sceneView } from "@zoonk/core/library/activities/templates/scene";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import {
  activityContentFixtures,
  regionPractice,
  sceneFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory } from "./demo-exam-lesson";
import strokes from "./mug-strokes.json";

export async function getMapLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");
  const title = t("South America");
  const explanation = t("Brazil covers much of eastern South America, along the Atlantic coast.");
  const hint = t("Follow the east coast to the widest part of the continent.");

  return {
    steps: [
      {
        content: {
          check: { explanation, kind: "interaction" },
          fields: regionPractice.fields,
          practice: {
            bridge: { text: t("Use the shape of the coastline to find a country."), title },
            hints: [{ text: t("Tap a country to mark it.") }, { text: hint }],
          },
          prompt: t("Find Brazil."),
          template: "mapExplorer",
        },
        kind: "activity",
      },
    ],
    title,
    tutor: {
      deeper: explanation,
      example: t("Chile is the long, narrow country on the west coast."),
      simpler: hint,
    },
  };
}

export async function getPianoLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");
  const title = t("Major and minor chords");
  const explanation = t("Lowering E to E flat changes C major to C minor. C and G stay the same.");
  const hint = t("Which note is in the middle of the chord?");

  return {
    presses: 1,
    steps: [
      {
        content: {
          check: { explanation, kind: "interaction" },
          fields: { ...activityContentFixtures.keyboardFretboard.fields, instruments: ["piano"] },
          practice: {
            bridge: {
              text: t("Listen to the chord, then change one note and hear the difference."),
              title,
            },
            hints: [{ text: t("Tap a marked key to lift that note.") }, { text: hint }],
          },
          prompt: t("Change one note to turn C major into C minor."),
          template: "keyboardFretboard",
        },
        kind: "activity",
      },
    ],
    title,
    tutor: {
      deeper: explanation,
      example: t("In D major, lower F sharp to F to get D minor."),
      simpler: hint,
    },
  };
}

export async function getRodsLesson(): Promise<DemoLessonStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const title = t("Electric charge");
  const explanation = t("With the fan off, only the charged rod pulls the paper closer.");
  const hint = t("Compare each strip with its position when the rods were far away.");
  const { rounds } = sceneFixtures.rods.fields;

  const view = sceneView(
    {
      rounds,
      switches: [
        {
          kind: "fan",
          label: t("Fan"),
          options: [
            t({
              description: "[fan] The fan is switched off in a physics experiment.",
              message: "Off",
            }),
            t({ description: "[fan] The fan is blowing in a physics experiment.", message: "On" }),
          ],
        },
        { kind: "distance", label: t("Rods"), options: [t("Far"), t("Close, no contact")] },
      ],
      things: [
        { item: "strip", name: t("Rod A") },
        { item: "strip", name: t("Rod B") },
      ],
      timing: "observe",
    },
    sceneLabels(locale),
  );

  return {
    steps: [
      {
        content: {
          check: { explanation, kind: "interaction" },
          fields: {
            ...view,
            rounds: rounds.map((round, index) => ({ ...round, views: view.rounds[index]?.views })),
          },
          practice: {
            bridge: {
              text: t("One rod is charged. Watch the paper strips to find out which one."),
              title,
            },
            hints: [{ text: hint }, { text: t("The fan can move the paper too.") }],
          },
          prompt: t("Test the rods and mark the charged one."),
          template: "scene",
        },
        kind: "activity",
      },
    ],
    title,
    tutor: {
      deeper: explanation,
      example: t("A balloon rubbed on your hair can pick up tiny pieces of paper."),
      simpler: hint,
    },
  };
}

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
