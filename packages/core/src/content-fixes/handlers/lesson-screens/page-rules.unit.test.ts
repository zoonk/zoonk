import { type AcademyCourseKind } from "@zoonk/db/enums";
import { describe, expect, it } from "vitest";
import { pageScreenProblems } from "./page-rules";

const image = { alt: "The invoice", prompt: "one" };
const action = { label: "Send it", url: "https://papertrail.example/new" };
const text = "Press **Send**.";

function problemsOf({
  content,
  index = 1,
  isLast = false,
  kind = "explanation",
  page = "howTo",
}: {
  content: object;
  index?: number;
  isLast?: boolean;
  kind?: "check" | "explanation" | "hook";
  page?: AcademyCourseKind;
}) {
  return pageScreenProblems({ content, kind }, { index, isLast, page, path: "screens[1]" });
}

const guess = {
  options: [
    { id: "a", isCorrect: true, text: "Nine days" },
    { id: "b", isCorrect: false, text: "A month" },
  ],
  question: "How long do they take to pay?",
  reveal: "Nine days, when it's sent the same day.",
  variant: "guess",
};

const pictured = {
  ...guess,
  options: guess.options.map((option) => ({ ...option, picture: { ...image, alt: "A list" } })),
};

describe(pageScreenProblems, () => {
  it.each([
    [
      "a step with a picture",
      { content: { image, ring: { height: 0.1, width: 0.1, x: 0, y: 0 }, text } },
    ],
    ["the button on the last one", { content: { action, image, text }, isLast: true }],
    ["a guess that opens a why", { content: guess, index: 0, kind: "hook", page: "why" }],
    ["two pictures to tell apart", { content: pictured, kind: "hook" }],
    ["bold marks past the limit", { content: { image, text: `**${"a".repeat(120)}**` } }],
  ] as const)("takes %s", (_name, screen) => {
    expect(problemsOf(screen)).toStrictEqual([]);
  });

  it.each([
    ["a question about what it said", { content: {}, kind: "check" }, "never tests anyone"],
    ["words alone", { content: { text } }, "attachment: { id, alt }"],
    ["a title", { content: { image, text, title: "Send it" } }, "Leave the title out"],
    ["a long line", { content: { image, text: "a".repeat(121) } }, "121 characters"],
    ["a button in the middle", { content: { action, image, text } }, "only the last screen"],
    ["an end that leads nowhere", { content: { image, text }, isLast: true }, "opens your product"],
    [
      "a guess in the middle of a why",
      { content: guess, kind: "hook", page: "why" },
      "first screen",
    ],
    [
      "a ring its frame cuts off",
      {
        content: {
          frame: { height: 0.42, width: 1, x: 0, y: 0.25 },
          image,
          ring: { height: 0.05, width: 0.1, x: 0.4, y: 0.73 },
          text,
        },
      },
      "Widen the frame",
    ],
    ["a guess in words in a how-to", { content: guess, index: 0, kind: "hook" }, "2 real pictures"],
  ] as const)("refuses %s, saying what to do", (_name, screen, says) => {
    expect(problemsOf(screen).join(" ")).toContain(says);
  });
});
