import { describe, expect, it } from "vitest";
import { readBarValue } from "./bar-value";
import { type DraftScreen, type LessonDraft } from "./draft-contract";
import { findDraftProblems } from "./draft-problems";

const id = () => crypto.randomUUID();

function picture(text = "Press **Send**."): DraftScreen {
  return { alt: "", frame: null, id: id(), pictureId: id(), ring: null, text, type: "picture" };
}

const ready: LessonDraft = {
  action: { label: "Open Invoices", url: "example.com/invoices" },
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
      pictureId: null,
      ring: null,
      text: " ",
      type: "picture",
    };

    expect(
      codes({ ...ready, action: { label: "", url: "example" }, screens: [picture(), empty] }),
    ).toStrictEqual([
      "picture: pickPicture",
      "text: fillIn",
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

  it("reads a bar's number and its unit the way each language writes them", () => {
    expect(readBarValue({ language: "pt", value: "35,5%" })).toStrictEqual({
      number: 35.5,
      unit: "%",
    });

    expect(readBarValue({ language: "en", value: "$1,200" })).toStrictEqual({
      number: 1200,
      unit: "$",
    });

    expect(readBarValue({ language: "en", value: "a lot" })).toBeNull();
  });
});
