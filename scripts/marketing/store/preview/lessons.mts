/* oxlint-disable no-magic-numbers -- Sample IDs, answer choices and activity values. */
import { toAppSteps } from "../../../../apps/api/src/lib/app-steps.ts";
import {
  activityStep,
  contentStep,
  practiceOf,
} from "../../../../packages/player/src/preview/preview-steps.ts";
import { activityContentFixtures } from "../../../../packages/testing/src/fixtures/activity-contents.ts";
import { balanceStep, earthStep, musicStep } from "../../studio/src/store/store-activities.ts";
import { getStoreExamples } from "../../studio/src/store/store-examples.ts";
import { selected } from "../../studio/src/store/store-question.ts";
import { type Market, question } from "./layout.mts";
import samples from "./samples.json" with { type: "json" };

export function id(index: number) {
  return `71be6024-11cd-4d55-b0cc-${String(index).padStart(12, "0")}`;
}
export const goalId = id(9);

function examStep(market: Market) {
  const exam = question(market);

  if ("options" in exam) {
    return { ...exam, visual: undefined };
  }

  const { name, categories, categoryLabel, values } = exam.chart;
  const options = market === "pt-BR" ? ["20%", "40%", "60%"] : ["20%", "25%", "30%"];

  return {
    ...exam,
    options: market === "fr-CA" ? options.map((option) => option.replace("%", " %")) : options,
    visual: {
      axisStart: null,
      categories,
      categoryLabel,
      chart: "bar",
      kind: "chart",
      series: [{ name, values }],
      source: null,
      title: name,
      unit: null,
      valueLabel: name,
    },
  };
}

function check({
  question: prompt,
  reason,
  options,
  visual,
}: {
  question: string;
  reason: string;
  options: string[];
  visual?: object;
}) {
  return contentStep("check", {
    content: {
      basis: null,
      options: options.map((text, i) => ({ id: `a${i}`, isCorrect: i === 1, reason, text })),
      question: prompt,
      visual,
    },
  });
}

export function sample(market: Market) {
  const lang = Object.keys(samples).find(
    (key): key is keyof typeof samples => market.split("-")[0] === key,
  );

  if (!lang) {
    throw new Error(`No samples for ${market}`);
  }

  const t = samples[lang];
  const examples = getStoreExamples(lang);
  const chem = structuredClone(activityContentFixtures.moleculeBuilder);
  chem.prompt = t.build;
  chem.check.explanation = t.bonds;
  const diagram = earthStep(examples, lang);

  if (!diagram.image) {
    throw new Error("Missing Earth diagram");
  }

  diagram.image = { ...diagram.image, id: id(300), url: "http://localhost:47638/earth.png" };
  const exam = examStep(market);
  const scene = { examples, id: market, locale: lang };
  const chart = selected({ ...scene, scene: "exam" });
  const work = selected({ ...scene, scene: "query" });

  const scenes = [
    ["balance", t.scale, balanceStep(lang)],
    ["lesson", examples.music.title, musicStep(examples, lang)],
    ["earth", examples.earth.title, diagram],
    [
      "chem",
      t.chem,
      activityStep({ content: { ...chem, practice: practiceOf(chem.prompt) }, language: lang }),
    ],
    ["exam", exam.title, check(exam)],
    ["work", work.title, work.step],
    ["chart", chart.title, chart.step],
  ] as const;

  const lessons = scenes.map(([name, title, item], i) => ({
    lessonId: id(i + 1),
    name,
    step: { ...item, id: id(101 + i) },
    title,
  }));

  return { lang, lessons, t };
}
export type Sample = ReturnType<typeof sample>;

export async function lessonData(
  { lessonId, title, step }: Sample["lessons"][number],
  language: string,
) {
  const steps = await toAppSteps({ language, steps: [step] });

  return {
    goalConnection: null,
    lesson: {
      canDo: null,
      chapter: null,
      description: title,
      id: lessonId,
      language,
      level: "beginner",
      readingScript: null,
      scriptChoices: [],
      skills: [],
      steps,
      summary: null,
      targetLanguage: null,
      title,
    },
    saved: false,
    status: "ready",
    tutorSuggestions: [],
  };
}
