import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoPlan, type PlanSolution } from "./demo-plan-story";

/** The next lesson's line and each lesson's drawing, for each solution's plan. */
export async function getSolutionCovers(): Promise<
  Record<PlanSolution, Pick<DemoPlan, "line" | "pictures">>
> {
  const t = await getExtracted("marketing");

  return {
    "career-change": {
      line: t({
        description:
          "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
        message: "A customer never ordered. Should they still be on your list?",
      }),
      pictures: ["receipt", "box", "name-tag"],
    },
    "grow-your-business": {
      line: t({
        description:
          "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
        message: "They’re already asking someone. Find out where.",
      }),
      pictures: ["name-tag", "notice-board", "smartphone"],
    },
    "language-learning": {
      line: t({
        description:
          "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
        message: "The machine only takes coins. Ask at the counter.",
      }),
      pictures: ["map", "bus", "car"],
    },
    "learn-anything": {
      line: t({
        description:
          "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
        message: "Why does a dim blue light do what a bright red one can’t?",
      }),
      pictures: ["laser", "flashlight", "coin"],
    },
    "school-and-college": {
      line: t({
        description:
          "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
        message: "Three equations look like a mess. Clear them one row at a time.",
      }),
      pictures: ["square-tile", "calculator", "pencil"],
    },
  };
}
