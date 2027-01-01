import { describe, expect, it } from "vitest";
import { pageScreenProblems } from "./page-rules";

const image = { alt: "The invoice", prompt: "one" };
const action = { label: "Send it", url: "https://papertrail.example/new" };
const text = "Press **Send**.";
const FILE = '```ts title="send.ts" {2}\nconst a = 1;\nsend(a);\n```';
const OUTPUT = "```text\nSent\n```";
const RUN = `\`\`\`bash\nnode send.ts\n\`\`\`\n${OUTPUT}`;

type Sent = { content: object; kind?: "activity" | "check" | "explanation" | "hook" };

const toStep = ({ content, kind = "explanation" }: Sent, index: number) => ({
  content,
  id: `step-${String(index)}`,
  kind,
  mediaAssetId: "image" in content ? "picture" : null,
  optionPictures: [
    { mediaAssetId: "one", optionId: "a" },
    { mediaAssetId: "two", optionId: "b" },
  ],
  originId: null,
});

const shown: Sent = { content: { image, text } };

/** Second of three screens, unless it's said to be first or last. */
function problemsOf(screen: Sent, place: "first" | "last" | "middle" = "middle") {
  const places = {
    first: [screen, shown, shown],
    last: [shown, shown, screen],
    middle: [shown, screen, shown],
  };

  const steps = places[place].map((one, index) => toStep(one, index));

  return pageScreenProblems({
    language: "en",
    stepId: `step-${String(places[place].indexOf(screen))}`,
    steps,
  });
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

const sort = {
  check: { explanation: "The first is a slip.", kind: "interaction" },
  fields: {
    groups: ["wait", "call"].map((id) => ({ id, label: id, rule: id })),
    items: ["wait", "call", "wait", "call"].map((groupId, index) => ({
      groupId,
      id: String(index),
      text: `Case ${String(index)}`,
      why: "It's late.",
    })),
  },
  prompt: "What does each late invoice need?",
  template: "categorize",
};

describe(pageScreenProblems, () => {
  it.each([
    [
      "a step with a picture",
      { content: { image, ring: { height: 0.1, width: 0.1, x: 0, y: 0 }, text } },
      "middle",
    ],
    ["the button on the last one", { content: { action, image, text } }, "last"],
    ["an end with no button", shown, "last"],
    ["a place to open on the way", { content: { action, image, text } }, "middle"],
    ["a guess", { content: guess, kind: "hook" }, "middle"],
    ["two pictures to tell apart", { content: pictured, kind: "hook" }, "first"],
    ["bold marks past the limit", { content: { image, text: `**${"a".repeat(140)}**` } }, "middle"],
    [
      "what a terminal prints, first",
      { content: { text: `Your tests ran.\n\n${OUTPUT}` } },
      "first",
    ],
    [
      "a file, what may go wrong and why",
      {
        content: {
          text: `Send it.\n\n${FILE}\n\n| You see | Do this |\n| - | - |\n| \`401\` | Log in |\n\nOnce is enough.`,
        },
      },
      "middle",
    ],
    ["cases to sort", { content: sort, kind: "activity" }, "middle"],
    ["words alone, for what nothing shows", { content: { text } }, "middle"],
    ["an end in a terminal", { content: { text: `Run it.\n\n${RUN}` } }, "last"],
  ] as const)("takes %s", (_name, screen, place) => {
    expect(problemsOf(screen, place)).toStrictEqual([]);
  });

  it.each([
    [
      "a question about what it said",
      { content: {}, kind: "check" },
      "middle",
      "never tests anyone",
    ],
    [
      "words alone that go on",
      { content: { text: `${text}\n\nThen wait.` } },
      "middle",
      "one line",
    ],
    [
      "a name too long for a list",
      { content: { image, text, title: "a".repeat(41) } },
      "middle",
      "content.title: 40 characters at most",
    ],
    [
      "a long line",
      { content: { image, text: "a".repeat(141) } },
      "middle",
      "content.text: too long",
    ],
    ["a list under a picture", { content: { image, text: "- One\n- Two" } }, "middle", "one line"],
    [
      "too few cases to sort",
      {
        content: { ...sort, fields: { ...sort.fields, items: sort.fields.items.slice(0, 3) } },
        kind: "activity",
      },
      "middle",
      "content.cases: use 4 to 6 cases",
    ],
    ["a guess with nothing after it", { content: guess, kind: "hook" }, "last", "end on a picture"],
    [
      "a command before its file",
      { content: { text: `Run it.\n\n${RUN}` } },
      "first",
      "what it prints",
    ],
    [
      "words between two blocks",
      { content: { text: `A\n\n${FILE}\n\nB\n\n${RUN}` } },
      "middle",
      "between the blocks",
    ],
    ["code under a picture", { content: { image, text: `A\n\n${FILE}` } }, "middle", "its own"],
    [
      "three pictures to tell apart",
      {
        content: {
          ...pictured,
          options: [...pictured.options, { ...pictured.options[1], id: "c" }],
        },
        kind: "hook",
      },
      "middle",
      "content.options: use 2 real pictures",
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
      "middle",
      "Widen the frame",
    ],
  ] as const)("refuses %s, saying what to do", (_name, screen, place, says) => {
    expect(problemsOf(screen, place).join(" ")).toContain(says);
  });
});
