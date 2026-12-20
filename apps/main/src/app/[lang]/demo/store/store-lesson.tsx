/* oxlint-disable no-magic-numbers -- The numbers are sample orders, bar values and answers. */
"use client";

import { type StoreExamples } from "@/lib/public/store-examples";
import { PlayerPreview } from "@zoonk/player/preview/player-preview";
import {
  type PreviewState,
  getPreviewEntry,
  previewLesson,
} from "@zoonk/player/preview/preview-catalog";
import { buildLesson } from "@zoonk/player/preview/preview-lesson";
import { activityStep, contentStep } from "@zoonk/player/preview/preview-steps";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { useMemo } from "react";

type Scene = { examples: StoreExamples; locale: SupportedLocale; scene: string; id: string };

const ENTRY = {
  orders: [
    ["A", 30],
    ["B", 80],
    ["C", 60],
  ],
  solution: "SELECT id, price FROM orders WHERE price > 50;",
};

function sql({ sql: words }: StoreExamples) {
  return activityStep({
    content: {
      check: { explanation: words.explanation, kind: "interaction" },
      fields: {
        expected: { columns: ["id", "price"], orderMatters: false, rows: ENTRY.orders.slice(1) },
        mistakes: [],
        solution: ENTRY.solution,
        tables: [
          {
            columns: [
              { name: "id", type: "text" },
              { name: "price", type: "integer" },
            ],
            name: "orders",
            rows: ENTRY.orders,
          },
        ],
      },
      prompt: words.prompt,
      template: "sqlPlayground",
    },
    id: "orders",
  });
}

function earth({ earth: sample }: StoreExamples) {
  const alt = sample.title;

  const content = {
    check: { explanation: sample.labels.slice(0, 3).join(" → "), kind: "interaction" },
    fields: {
      distractors: [sample.labels[3]],
      mixUps: [],
      parts: sample.labels.slice(0, 3).map((label) => ({ label, part: label.toLowerCase() })),
      picture: { alt, prompt: alt },
    },
    prompt: sample.prompt,
    template: "labeledDiagram",
  };

  return activityStep({
    content,
    id: "earth",
    image: { alt, height: 760, id: "earth", url: "/marketing/store/earth.svg", width: 1024 },
  });
}

function chartData({ chart }: StoreExamples, locale: SupportedLocale, id: string) {
  if (id === "pt-BR") {
    return {
      day: "Mês",
      days: ["Mar", "Abr", "Mai"],
      options: ["20%", "40%", "60%"],
      question: "De março a maio, o consumo caiu quantos por cento?",
      reason: "A queda foi de 200 litros. Divida 200 por 500 para obter 40%.",
      subject: "Consumo de água",
      topic: "Uso de água em casa",
      value: "Consumo em litros",
      values: [500, 400, 300],
    };
  }

  const percent = new Intl.NumberFormat(locale, { style: "percent" });

  return {
    ...chart,
    options: [0.2, 0.25, 0.3].map((value) => percent.format(value)),
    values: locale === "ja" ? [180, 240, 300] : [320, 400, 500],
  };
}

function selected({ examples, id, locale, scene }: Scene) {
  const sample = examples.markets.find((market) => market.id === id);
  const practice = scene === "work" ? sample?.practice : null;

  if (scene === "work" && !practice) {
    return { step: sql(examples), title: "SQL" };
  }

  const graph = chartData(examples, locale, id);

  const visual = {
    axisStart: null,
    categories: graph.days,
    categoryLabel: graph.day,
    chart: "bar",
    kind: "chart",
    series: [{ name: graph.value, values: graph.values }],
    source: null,
    title: graph.topic,
    unit: null,
    valueLabel: graph.value,
  };

  const { question, reason, options, subject } = practice ?? graph;

  const step = contentStep("check", {
    content: {
      basis: null,
      question,
      ...(practice ? { context: practice.context } : { visual }),
      options: options.map((text, index) => ({
        id: `choice-${index}`,
        isCorrect: index === 1,
        reason,
        text,
      })),
    },
    id: "study",
  });

  return { step, title: subject };
}

function story(props: Scene) {
  const { scene, id, examples, locale } = props;

  const interactive =
    scene === "earth" ||
    (scene === "work" && !examples.markets.find((entry) => entry.id === id)?.practice);

  const choice: PreviewState = interactive ? "answering" : "checked";
  const state: PreviewState = scene === "retry" ? "missed" : choice;

  if (scene === "tool" || scene === "move") {
    const entry = getPreviewEntry(`activity-${id}`);

    if (!entry) {
      return null;
    }

    if (scene === "move") {
      return { lesson: previewLesson(entry, "answering"), state: "answering" as const };
    }

    return { lesson: previewLesson(entry, state), state };
  }

  if (scene === "earth") {
    return {
      lesson: buildLesson([earth(examples)], {
        id: "earth",
        language: locale,
        title: examples.earth.title,
      }),
      state,
    };
  }

  if (scene === "lesson") {
    const content = structuredClone(activityContentFixtures.keyboardFretboard);
    content.prompt = examples.music.prompt;
    content.check.explanation = examples.music.explanation;
    content.fields.instruments = ["piano"];

    return {
      lesson: buildLesson([activityStep({ content, id: "music" })], {
        id: "major",
        language: locale,
        title: examples.music.title,
      }),
      state,
    };
  }

  const { step, title } = selected(props);
  return { lesson: buildLesson([step], { id: "practice", language: locale, title }), state };
}
export function StoreLesson(props: Scene) {
  const sample = useMemo(() => story(props), [props]);
  return sample ? <PlayerPreview {...sample} /> : null;
}
