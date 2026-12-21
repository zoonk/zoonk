import { type SupportedLocale } from "@zoonk/utils/locale";
import { de } from "./examples/store/de";
import { en } from "./examples/store/en";
import { es } from "./examples/store/es";
import { fr } from "./examples/store/fr";
import { it } from "./examples/store/it";
import { ja } from "./examples/store/ja";
import { ko } from "./examples/store/ko";
import { pl } from "./examples/store/pl";
import { pt } from "./examples/store/pt";
import { tr } from "./examples/store/tr";
import { STORE_MARKETS } from "./store-frames";
import { MARKET_SAMPLES, type StorePlan } from "./store-markets";

type Prompt = { explanation: string; prompt: string };

export type StoreSample = {
  algebra: StorePlan;
  language: StorePlan;
  music: Prompt & { title: string };
  turns: { question: string; answer: string }[];
  earth: { title: string; goal: string; prompt: string; labels: [string, string, string, string] };
  chart: {
    subject: string;
    topic: string;
    value: string;
    day: string;
    days: string[];
    question: string;
    reason: string;
  };
  sql: Prompt;
};

const stories: Record<SupportedLocale, StoreSample> = { de, en, es, fr, it, ja, ko, pl, pt, tr };

export function getStoreExamples(locale: SupportedLocale) {
  const story = stories[locale];

  const markets = [...new Set(Object.values(STORE_MARKETS).flat())]
    .filter((id) => id.split("-")[0] === locale)
    .map((id) => ({ ...MARKET_SAMPLES[id], id }));

  const plans = [
    { ...story.algebra, id: "plan" },
    { ...story.language, id: "languagePlan" },
    ...markets.map(({ plan, id }) => ({ ...plan, id })),
  ];

  return { ...story, markets, plans };
}
export type StoreExamples = ReturnType<typeof getStoreExamples>;
