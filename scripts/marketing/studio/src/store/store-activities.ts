/* oxlint-disable no-magic-numbers -- Where each box, pan and weight sits on the drawing. */
import { activityStep } from "@zoonk/player/preview/preview-steps";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import samples from "../../../store/fixtures/samples.json" with { type: "json" };
import { type StoreExamples } from "./store-examples";

/** The pins on the picture, each matched to its layer's name. */
export function earthStep({ earth: sample }: StoreExamples) {
  const alt = sample.title;

  const content = {
    check: { explanation: sample.labels.join(" → "), kind: "interaction" },
    fields: {
      pairs: sample.labels.map((label, index) => ({
        // The ids set the cards' order. These put 1, 2 and 3 in order, so a pair's badge has the picture's number.
        id: `earth-layer-${index}`,
        left: String(index + 1),
        right: label,
      })),
    },
    prompt: sample.prompt,
    template: "matchPairs",
  };

  return activityStep({
    content,
    id: "earth",
    image: { alt, height: 760, id: "earth", url: "/marketing/store/earth.svg", width: 1024 },
  });
}

export function musicStep({ music }: StoreExamples) {
  const content = structuredClone(activityContentFixtures.keyboardFretboard);
  content.prompt = music.prompt;
  content.check.explanation = music.explanation;
  content.fields.instruments = ["piano"];

  return activityStep({ content, id: "music" });
}

type Box = { at: number; label: string; side: "left" | "right"; width: number };

const BOX_HEIGHT = 24;
const PAN = 140;

/** How far a side hangs: it sinks as it gets heavier than the other. */
const HANGS = { left: "(10 * x - 30)", right: "(30 - 10 * x)" } as const;

function box({ at, label, side, width }: Box) {
  const top = `${PAN - BOX_HEIGHT} + ${HANGS[side]}`;

  return [
    {
      height: String(BOX_HEIGHT - 2),
      kind: "rectangle",
      tone: label === "x" ? "accent" : "secondary",
      width: String(width - 2),
      x: String(at),
      y: top,
    },
    {
      kind: "text",
      size: "14",
      text: label,
      tone: "ink",
      x: String(at + width / 2 - 5),
      y: `${top} + 16`,
    },
  ];
}

/** A tray as wide as its boxes, held by two strings. */
function pan(side: "left" | "right", center: number) {
  const hangs = HANGS[side];
  const line = { kind: "line", tone: "ink" };
  const [rim, floor] = [`${PAN - BOX_HEIGHT - 4} + ${hangs}`, `${PAN} + ${hangs}`];

  return [
    ...[center - 61, center + 61].flatMap((edge) => [
      { ...line, x: String(center), x2: String(edge), y: `50 + ${hangs}`, y2: rim },
      { ...line, x: String(edge), x2: String(edge), y: rim, y2: floor },
    ]),
    { ...line, x: String(center - 61), x2: String(center + 61), y: floor, y2: floor },
  ];
}

/** 4x + 1 = 2x + 7 on a scale that levels out at the right x. */
export function balanceStep(locale: keyof typeof samples) {
  const t = samples[locale];
  const bags = { left: [26, 50, 74, 98], right: [181, 205] };

  const items = [
    { kind: "line", tone: "ink", x: "160", x2: "160", y: "50", y2: "184" },
    { kind: "line", tone: "ink", x: "120", x2: "200", y: "184", y2: "184" },
    {
      kind: "line",
      tone: "ink",
      x: "80",
      x2: "240",
      y: `50 + ${HANGS.left}`,
      y2: `50 + ${HANGS.right}`,
    },
    ...pan("left", 80),
    ...pan("right", 240),
    ...bags.left.flatMap((at) => box({ at, label: "x", side: "left", width: 24 })),
    ...box({ at: 122, label: "1", side: "left", width: 10 }),
    ...bags.right.flatMap((at) => box({ at, label: "x", side: "right", width: 24 })),
    ...Array.from({ length: 7 }, (_, index) =>
      box({ at: 229 + index * 10, label: "1", side: "right", width: 10 }),
    ).flat(),
  ];

  const content = {
    check: {
      answer: 3,
      explanation: t.explain,
      inputs: [{ name: "x", value: 3 }],
      kind: "numeric",
      output: "x",
      question: t.weight,
      tolerance: { kind: "absolute", value: 0 },
      unit: "kg",
    },
    fields: {
      outputs: [
        { formula: "x", id: "x", label: "x", unit: "kg" },
        {
          formula: "sign(x - 3)",
          id: "scale",
          label: "4x + 1 | 2x + 7",
          states: [
            { label: "<", value: -1 },
            { label: "=", value: 0 },
            { label: ">", value: 1 },
          ],
        },
      ],
      shapes: { alt: t.scale, items },
      variables: [{ initial: 1, label: "x", max: 5, min: 1, name: "x", step: 1, unit: "kg" }],
    },
    prompt: "4x + 1 = 2x + 7",
    template: "formulaModel",
  };

  return activityStep({ content, id: "balance" });
}
