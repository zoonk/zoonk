import { numericCheck } from "./activity-checks";

const SLANTED = 45;
const LENGTHWISE = 90;

export const tubeSection = {
  basis: ["A lengthwise cut through the center shows both walls as bands."],
  check: numericCheck(LENGTHWISE, {
    explanation: "At 90° the cut runs along both walls.",
    inputs: [{ name: "angle", value: LENGTHWISE }],
    question: "At what angle do you see two bands?",
    unit: "°",
  }),
  fields: {
    outputs: [{ formula: "angle", id: "angle", label: "Cut angle", unit: "°" }],
    shapes: {
      alt: "Cross section of the tube.",
      items: [
        {
          description: "The two outlines form one ring.",
          kind: "ellipse",
          rx: "65 / cos(rad(angle))",
          ry: "65",
          when: { name: "angle", values: [0, SLANTED] },
          x: "160",
          y: "100",
        },
        {
          kind: "ellipse",
          rx: "36 / cos(rad(angle))",
          ry: "36",
          tone: "background",
          when: { name: "angle", values: [0, SLANTED] },
          x: "160",
          y: "100",
        },
        {
          height: "29",
          kind: "rectangle",
          when: { name: "angle", values: [LENGTHWISE] },
          width: "256",
          x: "32",
          y: "35",
        },
        {
          description: "The cut shows two separate bands.",
          height: "29",
          kind: "rectangle",
          when: { name: "angle", values: [LENGTHWISE] },
          width: "256",
          x: "32",
          y: "136",
        },
      ],
    },
    variables: [
      {
        initial: 0,
        label: "Cut angle",
        max: LENGTHWISE,
        min: 0,
        name: "angle",
        step: SLANTED,
        unit: "°",
      },
    ],
  },
  prompt: "Turn the cut through a round tube. Watch the outline change.",
  template: "formulaModel",
} as const;
