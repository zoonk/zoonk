/* oxlint-disable no-magic-numbers -- Practice chart for the store gallery. */
import { contentStep } from "@zoonk/player/preview/preview-steps";
import { type SupportedLocale } from "@zoonk/utils/locale";

const english = {
  question: "How many more applications were there in 2025 than in 2023?",
  title: "Applications",
  year: "Year",
};

const prompts: Partial<Record<SupportedLocale, typeof english>> = {
  es: {
    question: "¿Cuántas solicitudes más hubo en 2025 que en 2023?",
    title: "Solicitudes",
    year: "Año",
  },
  fr: {
    question: "Combien de candidatures de plus en 2025 qu’en 2023 ?",
    title: "Candidatures",
    year: "Année",
  },
  it: {
    question: "Quante domande in più sono arrivate nel 2025 rispetto al 2023?",
    title: "Domande ricevute",
    year: "Anno",
  },
  ja: english,
  ko: english,
  pt: {
    question: "Quantas inscrições a mais houve em 2025 do que em 2023?",
    title: "Inscrições",
    year: "Ano",
  },
  tr: {
    question: "2025’te 2023’e göre kaç başvuru daha yapıldı?",
    title: "Başvurular",
    year: "Yıl",
  },
};

export function applications(locale: SupportedLocale) {
  const prompt = prompts[locale];

  if (!prompt) {
    throw new Error(`Missing practice sample for ${locale}`);
  }

  const { title, year, question } = prompt;

  return {
    step: contentStep("check", {
      content: {
        basis: null,
        options: ["60", "130", "90"].map((text, index) => ({
          id: `growth-${index}`,
          isCorrect: index === 1,
          reason: "410 − 280 = 130",
          text,
        })),
        question,
        visual: {
          axisStart: null,
          categories: ["2022", "2023", "2024", "2025"],
          categoryLabel: year,
          chart: "line",
          kind: "chart",
          series: [{ name: title, values: [320, 280, 350, 410] }],
          source: null,
          title: "2022 → 2025",
          unit: null,
          valueLabel: title,
        },
      },
    }),
    title,
  };
}
