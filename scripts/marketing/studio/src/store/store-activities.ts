/* oxlint-disable no-magic-numbers -- The sample orders. */
import { guideWords } from "@zoonk/core/library/activities/guide/words/guide-words";
import { activityStep, practiceOf } from "@zoonk/player/preview/preview-steps";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { type SupportedLocale } from "@zoonk/utils/locale";
import samples from "../../../store/preview/samples.json" with { type: "json" };
import { type StoreExamples } from "./store-examples";

export function earthStep({ earth: sample }: StoreExamples, language: SupportedLocale) {
  const alt = sample.title;

  const content = {
    check: { explanation: sample.labels.slice(0, 3).join(" → "), kind: "interaction" },
    fields: {
      distractors: [sample.labels[3]],
      mixUps: [],
      parts: sample.labels.slice(0, 3).map((label) => ({ label, part: label.toLowerCase() })),
      picture: { alt, prompt: alt },
    },
    practice: practiceOf(sample.prompt),
    prompt: sample.prompt,
    template: "labeledDiagram",
  };

  return activityStep({
    content,
    id: "earth",
    image: { alt, height: 760, id: "earth", url: "/marketing/store/earth.svg", width: 1024 },
    language,
  });
}

export function musicStep({ music }: StoreExamples, language: SupportedLocale) {
  const { check, fields, ...keyboard } = activityContentFixtures.keyboardFretboard;

  const content = {
    ...keyboard,
    check: { ...check, explanation: music.explanation },
    fields: { ...fields, instruments: ["piano"] },
    practice: practiceOf(music.prompt),
    prompt: music.prompt,
  };

  return activityStep({ content, id: "music", language });
}

export function balanceStep(language: SupportedLocale) {
  const t = samples[language];
  const balance = structuredClone(activityContentFixtures.balance);
  balance.prompt = t.remove;
  Object.assign(balance.check, { explanation: t.explain, question: t.weight });
  balance.fields.hints = [{ hint: t.remove, move: "−x" }];

  for (const object of balance.fields.objects) {
    if (object.symbol === "x") {
      object.label = "x";
    }
  }

  for (const [i, step] of balance.fields.steps.entries()) {
    step.move = ["−2x", "−1 kg", "÷2"][i] ?? step.move;
  }

  return activityStep({
    content: { ...balance, practice: practiceOf(t.remove) },
    id: "balance",
    language,
  });
}

const ORDERS = {
  columns: ["id", "price"],
  rows: [
    ["A", 30],
    ["B", 80],
    ["C", 60],
  ],
};

/** The query with its last piece to pick: which orders cost more than 50. */
export function sqlStep({ sql }: StoreExamples, language: SupportedLocale) {
  const { columns, rows } = ORDERS;
  const over = { columns, rows: rows.slice(1) };
  const under = { columns, rows: rows.slice(0, 1) };

  const content = {
    check: { explanation: sql.explanation, kind: "interaction" },
    data: { isExample: true },
    fields: {
      expected: { ...over, orderMatters: false },
      mistakes: [],
      solution: "SELECT id, price\nFROM orders\nWHERE price > 50;",
      steps: [
        {
          answer: [">"],
          ask: guideWords(language).goesHere,
          code: "SELECT id, price\nFROM orders\nWHERE price ____ 50;",
          others: [{ line: sql.explanation, shows: under, text: "<" }],
          shows: over,
          tell: sql.prompt,
          why: sql.explanation,
        },
      ],
      tables: [
        {
          columns: [
            { name: "id", type: "text" },
            { name: "price", type: "integer" },
          ],
          name: "orders",
          rows,
        },
      ],
    },
    practice: practiceOf(sql.prompt),
    prompt: sql.prompt,
    template: "sqlPlayground",
  };

  return activityStep({ content, id: "orders", language });
}
