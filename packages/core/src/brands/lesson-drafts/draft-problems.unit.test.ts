import { describe, expect, it } from "vitest";
import { readBarValue, writeBarValue } from "./bar-value";
import { type DraftScreen, type LessonDraft, type ScreenOf } from "./draft-contract";
import { findDraftProblems } from "./draft-problems";

const id = () => crypto.randomUUID();

function picture(text = "Press **Send**."): DraftScreen {
  return {
    alt: "",
    frame: null,
    id: id(),
    link: null,
    pictureId: id(),
    place: null,
    ring: null,
    text,
    type: "picture",
  };
}

const words = (): ScreenOf<"words"> => ({
  id: id(),
  link: null,
  text: "It’s live.",
  type: "words",
});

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

function codeScreen(
  blocks: ScreenOf<"code">["blocks"],
  change: Partial<ScreenOf<"code">> = {},
): DraftScreen {
  return {
    blocks,
    fixes: [],
    id: id(),
    link: null,
    text: "Send it.",
    type: "code",
    why: "",
    ...change,
  };
}

const file = (text = "send();"): ScreenOf<"code">["blocks"][number] => ({
  code: text,
  id: "file",
  language: "ts",
  marked: [],
  name: "send.ts",
  type: "file",
});

const terminal = (commands = ""): ScreenOf<"code">["blocks"][number] => ({
  commands,
  id: "terminal",
  output: "Sent",
  type: "terminal",
});

const noButton = { label: "", url: "" };

describe("what keeps a lesson from its page", () => {
  it("is nothing once every picture has a line and the button goes somewhere", () => {
    expect(codes(ready)).toStrictEqual([]);
    expect(codes({ ...ready, screens: [guess, ...ready.screens] })).toStrictEqual([]);
  });

  it.each(["howTo", "why"] as const)(
    "is nothing for a %s of code that ends in a terminal, with a guess before its answer",
    (kind) => {
      const screens = [
        codeScreen([terminal()]),
        guess,
        codeScreen([file()]),
        codeScreen([terminal("node send.ts")]),
      ];

      expect(codes({ ...ready, action: noButton, kind, screens })).toStrictEqual([]);
    },
  );

  it.each([
    ["a command that can't give it yet", codeScreen([terminal("node send.ts")]), "commandFirst"],
    ["a file", codeScreen([file()]), "openOnResult"],
  ])("is a first screen that shows %s instead of the result", (_name, first, problem) => {
    expect(codes({ ...ready, screens: [first, picture()] })).toStrictEqual([`screen: ${problem}`]);
  });

  it("is a file nobody reads to its end, or more that can go wrong than anyone looks through", () => {
    const fixes = Array.from({ length: 5 }, (_row, index) => ({
      fix: "Run it again",
      id: String(index),
      says: "`401`",
    }));

    expect(
      codes({
        ...ready,
        screens: [
          picture(),
          codeScreen([file(Array.from({ length: 251 }, () => "send();").join("\n"))], { fixes }),
        ],
      }),
    ).toStrictEqual(["blocks.file: tooLong", "fixes: tooLong"]);
  });

  it("is a step with no picture that doesn't name what to look for, and never one that does", () => {
    const place = { kind: "press", label: "Send", path: "Invoices > New", value: "" } as const;
    const drawn = { ...picture(), pictureId: null, place } as ScreenOf<"picture">;
    const lesson = (screen: DraftScreen) => ({ ...ready, screens: [screen, picture()] });

    expect(codes(lesson(drawn))).toStrictEqual([]);
    expect(codes(lesson({ ...drawn, place: null }))).toStrictEqual(["picture: pickPicture"]);

    expect(
      codes(lesson({ ...drawn, place: { ...place, label: " ", path: "a > b > c > d > e" } })),
    ).toStrictEqual(["place.label: fillIn", "place.path: tooLong"]);
  });

  it("is half a button, or two on the last screen", () => {
    expect(codes({ ...ready, action: { label: "", url: "example.com" } })).toStrictEqual([
      "action.label: fillIn",
    ]);

    const linked = codeScreen([terminal("send")], {
      link: { label: "Open it", url: "example.com" },
    });

    expect(codes({ ...ready, screens: [picture(), linked] })).toStrictEqual(["link: twoButtons"]);
    expect(codes({ ...ready, action: noButton, screens: [picture(), linked] })).toStrictEqual([]);
    expect(codes({ ...ready, screens: [picture(), linked, picture()] })).toStrictEqual([]);
  });

  it("is named where it is", () => {
    const empty: DraftScreen = {
      alt: "",
      frame: null,
      id: id(),
      link: null,
      pictureId: null,
      place: null,
      ring: null,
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
      "action.label: fillIn",
      "action.url: notAddress",
      "cover: pickCover",
    ]);
  });

  it("is a sort with a group nobody fills, beside a guess, or first", () => {
    const sort: ScreenOf<"sort"> = {
      cases: ["a", "b", "a", "b"].map((groupId, index) => ({
        groupId,
        id: String(index),
        text: `Case ${String(index)}`,
        why: "It's late.",
      })),
      groups: [
        { id: "a", name: "Wait" },
        { id: "b", name: "Call" },
      ],
      id: id(),
      question: "What does each late invoice need?",
      reveal: "The first is a slip.",
      type: "sort",
    };

    const empty = { ...sort, groups: [...sort.groups, { id: "c", name: "Remind them" }] };

    expect(codes({ ...ready, screens: [picture(), sort, picture()] })).toStrictEqual([]);

    expect(codes({ ...ready, screens: [picture(), empty, picture()] })).toStrictEqual([
      "groups.c: emptyGroup",
    ]);

    expect(codes({ ...ready, screens: [guess, picture(), sort, picture()] })).toStrictEqual([
      "screens: tooManyGuesses",
    ]);

    expect(codes({ ...ready, screens: [sort, picture()] })).toStrictEqual(["screen: openOnResult"]);
  });

  it("is a fourth screen of words alone, which may open and end a lesson", () => {
    expect(codes({ ...ready, screens: [words(), picture(), words()] })).toStrictEqual([]);

    expect(codes({ ...ready, screens: [words(), { ...words(), text: " " }] })).toStrictEqual([
      "text: fillIn",
    ]);

    expect(
      codes({ ...ready, screens: [words(), words(), words(), words(), picture()] }),
    ).toStrictEqual(["screens: tooManyWords"]);
  });

  it("is a guess with no answer after it, or a third one", () => {
    const again = { ...guess, id: id() };

    expect(codes({ ...ready, screens: [picture(), guess] })).toStrictEqual([
      "screen: endOnProduct",
    ]);

    expect(codes({ ...ready, screens: [guess, again, picture()] })).toStrictEqual([
      "screen: answerNext",
    ]);

    expect(
      codes({
        ...ready,
        screens: [guess, picture(), again, picture(), { ...guess, id: id() }, picture()],
      }),
    ).toStrictEqual(["screens: tooManyGuesses"]);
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
