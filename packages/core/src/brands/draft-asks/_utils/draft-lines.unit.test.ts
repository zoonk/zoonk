import { describe, expect, it } from "vitest";
import { type LessonDraft } from "../../lesson-drafts/draft-contract";
import { listLines, toTranslated } from "./draft-lines";

const bar = (name: string, value: string) => ({ id: name, name, value });

const draft: LessonDraft = {
  action: { label: "", url: "example.com" },
  cover: null,
  kind: "why",
  language: "en",
  problemId: null,
  productId: null,
  screens: [
    {
      bars: [bar("By hand", "1,200 h"), bar("With us", "2.5 h"), bar("Next year", "0.004 h")],
      id: crypto.randomUUID(),
      source: "",
      text: "Hours a year",
      type: "bars",
    },
  ],
  title: "Get your week back",
};

describe(toTranslated, () => {
  it("keeps every number the same size, however its language writes it", () => {
    const texts = listLines(draft).map(({ text }) => text);

    expect(toTranslated(draft, { language: "pt", texts }).screens).toMatchObject([
      { bars: [{ value: "1.200 h" }, { value: "2,5 h" }, { value: "0,004 h" }] },
    ]);
  });
});
