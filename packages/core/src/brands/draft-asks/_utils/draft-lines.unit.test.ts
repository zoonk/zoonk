import { describe, expect, it } from "vitest";
import { type LessonDraft } from "../../lesson-drafts/draft-contract";
import { listLines, toTranslated } from "./draft-lines";

const bar = (name: string, value: string) => ({ id: name, name, value });

const chart = (...bars: ReturnType<typeof bar>[]): LessonDraft => ({
  action: { label: "", url: "example.com" },
  cover: null,
  kind: "why",
  language: "en",
  problemId: null,
  productId: null,
  screens: [
    {
      bars,
      id: crypto.randomUUID(),
      source: "Our customers, 2026",
      text: "Hours a year",
      type: "bars",
    },
  ],
  title: "Get your week back",
});

describe(toTranslated, () => {
  it("keeps every number the same size, however its language writes it", () => {
    const draft = chart(
      bar("By hand", "1,200 h"),
      bar("With us", "2.5 h"),
      bar("Next year", "0.004 h"),
    );

    const texts = listLines(draft).map(({ text }) => text);

    expect(toTranslated(draft, { language: "pt", texts }).screens).toMatchObject([
      { bars: [{ value: "1.200 h" }, { value: "2,5 h" }, { value: "0,004 h" }] },
    ]);
  });

  it("says what a number counts and where it comes from in the new language", () => {
    const draft = chart(bar("By hand", "1,200 days"), bar("With us", "$45 per month"));

    const words: Record<string, string> = {
      "$ per month": "$ por mês",
      "Our customers, 2026": "Nossos clientes, 2026",
      days: "dias",
    };

    const texts = listLines(draft).map(({ text }) => words[text] ?? text);

    expect(toTranslated(draft, { language: "pt", texts }).screens).toMatchObject([
      {
        bars: [{ value: "1.200 dias" }, { value: "$ 45 por mês" }],
        source: "Nossos clientes, 2026",
      },
    ]);
  });

  it("says every group, case and reason of a sort in the new language, in its place", () => {
    const [draft, sort] = [
      chart(),
      {
        cases: [{ groupId: "call", id: "a", text: "Late three times", why: "A note didn't work." }],
        groups: [{ id: "call", name: "Call" }],
        id: crypto.randomUUID(),
        question: "What does it need?",
        reveal: "The third is a habit.",
        type: "sort" as const,
      },
    ];

    const lesson = { ...draft, screens: [sort] };
    const texts = listLines(lesson).map(({ text }) => `pt: ${text}`);

    expect(toTranslated(lesson, { language: "pt", texts }).screens).toStrictEqual([
      {
        ...sort,
        cases: [
          {
            groupId: "call",
            id: "a",
            text: "pt: Late three times",
            why: "pt: A note didn't work.",
          },
        ],
        groups: [{ id: "call", name: "pt: Call" }],
        question: "pt: What does it need?",
        reveal: "pt: The third is a habit.",
      },
    ]);
  });
});
