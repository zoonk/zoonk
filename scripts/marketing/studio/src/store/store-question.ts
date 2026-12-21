/* oxlint-disable no-magic-numbers -- The sample orders, bar values and answers. */
import { activityStep, contentStep } from "@zoonk/player/preview/preview-steps";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { applications } from "./store-applications";
import { type StoreExamples } from "./store-examples";

export type Scene = { examples: StoreExamples; locale: SupportedLocale; scene: string; id: string };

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

function query({ sql: words }: StoreExamples) {
  const options = ["< 50", "> 50", "= 50"];

  return contentStep("check", {
    content: {
      basis: null,
      context: "SELECT id, price FROM orders",
      options: options.map((filter, index) => ({
        id: `query-${index}`,
        isCorrect: index === 1,
        reason: words.explanation,
        text: `WHERE price ${filter}`,
      })),
      question: words.prompt,
      visual: {
        axisStart: null,
        categories: ENTRY.orders.map(([order]) => order),
        categoryLabel: "id",
        chart: "bar",
        kind: "chart",
        series: [{ name: "price", values: ENTRY.orders.map(([, price]) => price) }],
        source: null,
        title: "orders",
        unit: "$",
        valueLabel: "price",
      },
    },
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

export function selected({ examples, id, locale, scene }: Scene) {
  const sample = examples.markets.find((market) => market.id === id);

  const practice = scene === "work" || scene === "query" ? sample?.practice : null;

  if (scene === "query" && !practice) {
    return { step: query(examples), title: "SQL" };
  }

  if (scene === "query" && id !== "en-GB") {
    return applications(locale);
  }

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

  const gradient = {
    ...visual,
    categories: ["0", "1", "2", "3", "4"],
    categoryLabel: "x",
    chart: "line",
    series: [{ name: "f(x)", values: [0, 4, 10, 18, 28] }],
    title: "f(x) = x² + 3x",
    valueLabel: "f(x)",
  };

  const illustration = scene === "query" ? gradient : undefined;

  const step = contentStep("check", {
    content: {
      basis: null,
      context: practice?.context,
      options: options.map((text, index) => ({
        id: `choice-${index}`,
        isCorrect: index === 1,
        reason,
        text,
      })),
      question,
      visual: practice ? illustration : visual,
    },
    id: "study",
  });

  return { step, title: subject };
}
