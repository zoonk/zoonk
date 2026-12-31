import "server-only";
import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { type DemoPlan, getSolutionPlan } from "./demo-plan-story";

/** Every country has its own exam and essay, so the line and the pictures fit any of them. */
export async function getExamPlan(kind: "essay" | "exam"): Promise<DemoPlan> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const { exam, writing } = getLocaleExampleSet(locale);

  return {
    ...(kind === "essay" ? writing : exam),
    line: t({
      description:
        "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
      message: "Where most people lose points, and how to keep yours.",
    }),
    pictures:
      kind === "essay" ? ["sticky-note", "newspaper", "pen"] : ["pencil", "exam-paper", "pen"],
  };
}

/** The language plan at its call, once its lessons are done. */
export async function getCallPlan(): Promise<DemoPlan> {
  const [t, plan] = await Promise.all([
    getExtracted("marketing"),
    getSolutionPlan("language-learning"),
  ]);

  return {
    ...plan,
    line: t({
      description:
        "The one line under a practice call in an example study plan on a public page: who the learner talks to and what they have to get done.",
      message: "A taxi driver asks where you’re going. Tell them, and agree on a price.",
    }),
  };
}

/** The plan about a restaurant's costs. */
export async function getCostsPlan(): Promise<DemoPlan> {
  const [t, [, plan]] = await Promise.all([
    getExtracted("marketing"),
    getMorePlans("grow-your-business"),
  ]);

  return {
    ...plan,
    line: t({
      description:
        "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
      message: "The rent is due even when nobody comes in to eat.",
    }),
    pictures: ["receipt", "refrigerator", "price-tag"],
  };
}

/** The plan a file starts: its chapter, the next lessons from it, then the chapter after. */
export async function getMaterialPlan(goal: string, title: string): Promise<DemoPlan> {
  const t = await getExtracted("marketing");

  return {
    goal,
    lessons: {
      next: t({
        description:
          "A lesson's title in an example study plan built from a biology file, on a public page.",
        message: "How cells divide",
      }),
      title,
      titles: [
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "What a cell is made of",
        }),
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "The cell membrane",
        }),
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "How cells get energy",
        }),
      ],
    },
    line: t({
      description:
        "The one line under a lesson's title in an example study plan on a public page: a concrete scene or problem from the lesson, that makes someone want to open it.",
      message: "It keeps the cell together, and still lets the right things in.",
    }),
    pictures: ["leaf", "open-window", "battery"],
  };
}
