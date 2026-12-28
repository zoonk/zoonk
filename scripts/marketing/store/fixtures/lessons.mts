/* oxlint-disable no-magic-numbers -- Sample IDs. */
import { toAppSteps } from "../../../../apps/api/src/lib/app-steps.ts";
import { balanceStep, earthStep } from "../../studio/src/store/store-activities.ts";
import { getStoreExamples } from "../../studio/src/store/store-examples.ts";
import { type StoreMarket } from "../../studio/src/store/store-frames.ts";
import { selected } from "../../studio/src/store/store-question.ts";
import samples from "./samples.json" with { type: "json" };

export function id(index: number) {
  return `71be6024-11cd-4d55-b0cc-${String(index).padStart(12, "0")}`;
}
export const goalId = id(9);

export function sample(market: StoreMarket) {
  const lang = Object.keys(samples).find(
    (key): key is keyof typeof samples => market.split("-")[0] === key,
  );

  if (!lang) {
    throw new Error(`No samples for ${market}`);
  }

  const t = samples[lang];
  const examples = getStoreExamples(lang);
  const diagram = earthStep(examples);

  if (!diagram.image) {
    throw new Error("Missing Earth diagram");
  }

  diagram.image = { ...diagram.image, id: id(300), url: "http://localhost:47638/earth.png" };
  const scene = { examples, id: market, locale: lang };
  const chart = selected({ ...scene, scene: "exam" });
  const work = selected({ ...scene, scene: "query" });

  const scenes = [
    ["balance", t.scale, balanceStep(lang)],
    ["earth", examples.earth.title, diagram],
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
  const steps = await toAppSteps([step]);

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
