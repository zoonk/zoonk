import { describe, expect, it } from "vitest";
import { readBarValue, writeBarValue } from "./bar-value";
import { type DraftScreen, type LessonDraft } from "./draft-contract";
import { findDraftProblems } from "./draft-problems";

const id = () => crypto.randomUUID();

function picture(text = "Press **Send**."): DraftScreen {
  return {
    alt: "",
    frame: null,
    id: id(),
    link: null,
    pictureId: id(),
    ring: null,
    shot: "",
    text,
    type: "picture",
  };
}

const ready: LessonDraft = {
  action: { label: "Open Invoices", url: "example.com/invoices" },
  cover: "receipt",
  kind: "why",
  language: "en",
  problemId: null,
  productId: id(),
  screens: [picture(), picture()],
  title: "Get paid on time",
};

const codes = (draft: LessonDraft) =>
  findDraftProblems(draft).map(({ code, field }) => `${field}: ${code}`);

const guess: DraftScreen = {
  id: id(),
  options: [
    { id: "a", isCorrect: true, text: "Friday" },
    { id: "b", isCorrect: false, text: "Monday" },
  ],
  question: "When do most invoices get paid?",
  reveal: "On Friday.",
  type: "try",
};

describe("what keeps a lesson from its page", () => {
  it("is nothing once every picture has a line and the button goes somewhere", () => {
    expect(codes(ready)).toStrictEqual([]);
    expect(codes({ ...ready, screens: [guess, ...ready.screens] })).toStrictEqual([]);
  });

  it("is named where it is", () => {
    const empty: DraftScreen = {
      alt: "",
      frame: null,
      id: id(),
      link: null,
      pictureId: null,
      ring: null,
      shot: "",
      text: " ",
      type: "picture",
    };

    expect(
      codes({
        ...ready,
        action: { label: "", url: "example" },
        cover: null,
        screens: [picture(), empty],
      }),
    ).toStrictEqual([
      "picture: pickPicture",
      "text: fillIn",
      "cover: pickCover",
      "action.label: fillIn",
      "action.url: notAddress",
    ]);
  });

  it("is a question anywhere but first, and one at all in a how-to", () => {
    expect(codes({ ...ready, screens: [picture(), guess] })).toStrictEqual([
      "screen: onlyFirst",
      "screen: endOnPicture",
    ]);

    expect(codes({ ...ready, kind: "howTo", screens: [guess, picture()] })).toStrictEqual([
      "screen: wrongKind",
    ]);
  });

  it.each([
    { language: "pt", number: 35.5, unit: "%", value: "35,5%" },
    { language: "en", number: 99.999, unit: "%", value: "99.999%" },
    { language: "en", number: 0.004, unit: "s", value: "0.004 s" },
    { language: "en", number: 1200, unit: "$", value: "$1,200" },
    { language: "en", number: 12.5, unit: "$", value: "$12.50" },
    { language: "en", number: -5, unit: "$", value: "\u2212$5" },
    { language: "fr", number: 1200, unit: "€", value: "1 200 €" },
    { language: "pt", number: 45, unit: "R$ por mês", value: "R$ 45 por mês" },
  ])("reads a bar's $value and writes it back the same", ({ language, number, unit, value }) => {
    expect(readBarValue({ language, value })).toStrictEqual({ number, unit });
    expect(writeBarValue({ language, number, unit })).toBe(value);
  });

  it.each([
    { number: 0.5, value: ".5%" },
    { number: -0.5, value: "-.5%" },
  ])("keeps the size and the sign of $value, written without its zero", ({ number, value }) => {
    expect(readBarValue({ language: "en", value })).toStrictEqual({ number, unit: "%" });
  });

  it.each(["a lot", "<1%", "about 80%"])("never draws %s, which a bar can't say", (value) => {
    expect(readBarValue({ language: "en", value })).toBeNull();
  });
});
