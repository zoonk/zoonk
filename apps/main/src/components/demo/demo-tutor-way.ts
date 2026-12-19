import "server-only";
import {
  type TeachingChangeView,
  type TutorFigureView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { getExtracted } from "next-intl/server";

/** The town on the percent change lesson every Personal tutor example shares. */
export const TOWN = { grown: 10_000, start: 40_000 };

const TALLEST = 60_000;

/** The town's bars rise from the frame's floor, the tallest (60,000 people) 150 high. */
const barHeight = (slider: string) => `${slider} / ${TALLEST} * 150`;
const barTop = (slider: string) => `170 - ${barHeight(slider)}`;

/**
 * The percent change screen drawn the way the learner asked: the town before and now as two bars,
 * with sliders, as the buddy's teaching change shows it before Apply.
 */
async function getTownDrawing(): Promise<TutorFigureView> {
  const t = await getExtracted("marketing");

  const before = t({
    description:
      "A slider's label in an example drawing on a public page: how many people a town had before it grew.",
    message: "Before",
  });

  const now = t({
    description:
      "A slider's label in an example drawing on a public page: how many people the town has now.",
    message: "Now",
  });

  const people = t({
    description:
      "The unit of a slider in an example drawing on a public page, as in 40,000 people.",
    message: "people",
  });

  return {
    content: {
      fields: {
        outputs: [
          {
            formula: "(now - before) / before * 100",
            id: "change",
            label: t({
              description: "An output's label in an example drawing on a public page.",
              message: "Percent change",
            }),
            unit: "%",
          },
        ],
        shapes: {
          alt: t(
            "The town drawn as two bars: its people before and now. The part of the second bar above the first is the change.",
          ),
          items: [
            {
              description: t("The town before: its height is the Before slider."),
              height: barHeight("before"),
              kind: "rectangle",
              tone: "secondary",
              width: "80",
              x: "50",
              y: barTop("before"),
            },
            {
              description: t("The town now: its height is the Now slider."),
              height: barHeight("now"),
              kind: "rectangle",
              tone: "secondary",
              width: "80",
              x: "190",
              y: barTop("now"),
            },
            {
              description: t("Where the town started, carried over to the second bar."),
              kind: "line",
              tone: "ink",
              x: "50",
              x2: "270",
              y: barTop("before"),
              y2: barTop("before"),
            },
            {
              arrow: true,
              description: t("The change: from where the town started to where it is now."),
              kind: "line",
              tone: "accent",
              x: "230",
              x2: "230",
              y: barTop("before"),
              y2: barTop("now"),
            },
            { kind: "text", size: "12", text: before, tone: "ink", x: "68", y: "190" },
            { kind: "text", size: "12", text: now, tone: "ink", x: "218", y: "190" },
          ],
        },
        variables: [
          {
            initial: TOWN.start,
            label: before,
            max: TALLEST,
            min: 10_000,
            name: "before",
            step: 10_000,
            unit: people,
          },
          {
            initial: TOWN.start + TOWN.grown,
            label: now,
            max: TALLEST,
            min: 10_000,
            name: "now",
            step: 10_000,
            unit: people,
          },
        ],
      },
      template: "formulaModel",
    },
    form: "explorable",
    id: "00000000-0000-4000-8000-0000000000c5",
    status: "ready",
  };
}

/**
 * The same learner asks to be taught with drawings: the buddy draws this screen that way and offers
 * to apply it here and to the next lessons.
 */
export async function getWayTurn() {
  const t = await getExtracted("marketing");

  const question = t({
    description:
      "An example question a learner asks the study buddy on a public page: to be taught with drawings from now on.",
    message: "I get it faster with drawings. Can you show it that way?",
  });

  return {
    answer: t({
      description:
        "An example answer from the study buddy on a public page, above its drawing of a town's people before and now as two bars, with an arrow for the change. Markdown is allowed.",
      message: "Here’s the town as two bars. The arrow is the change.",
    }),
    figure: await getTownDrawing(),
    question,
    teachingChange: {
      canApply: true,
      forms: ["diagram", "explorable"],
      id: "00000000-0000-4000-8000-0000000000c4",
      reach: ["screen", "lessons"],
      status: "proposed",
      text: question,
    } satisfies TeachingChangeView,
  };
}
