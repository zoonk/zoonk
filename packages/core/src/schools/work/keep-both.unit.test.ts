import { describe, expect, it } from "vitest";
import { keepBoth } from "./keep-both";

const OLD = "Rain falls on the hills.";
const NEWER = `${OLD} Then it runs to the sea.`;

/** What a page left open shows with an essay the school has a newer one of. */
describe("two texts kept as one", () => {
  it.each([
    {
      atSchool: OLD,
      case: "the text it knew",
      kept: "Rain falls.",
      over: [OLD],
      text: "Rain falls.",
    },
    {
      atSchool: NEWER,
      case: "one it goes on from",
      kept: `${NEWER} So.`,
      over: [OLD],
      text: `${NEWER} So.`,
    },
    {
      atSchool: NEWER,
      case: "newer words",
      kept: `${NEWER}\n\nI saw it.`,
      over: [OLD],
      text: `${OLD} I saw it.`,
    },
    { atSchool: NEWER, case: "nothing new here", kept: NEWER, over: [OLD], text: "Rain falls on" },
    {
      atSchool: "Rain comes down. Then it runs.",
      case: "an old start mended on the other device",
      kept: "Rain comes down. Then it runs.\n\nI saw it.",
      over: [OLD],
      text: `${OLD} I saw it.`,
    },
    {
      atSchool: "It grows fast",
      case: "a word that begins alike",
      kept: "It grows fast\n\ngrew slowly",
      over: ["It "],
      text: "It grew slowly",
    },
    {
      atSchool: `${NEWER}\n\nI saw`,
      case: "its own last words, sent with no answer",
      kept: `${NEWER}\n\nI saw it twice.`,
      over: [OLD, `${OLD} I saw`],
      text: `${OLD} I saw it twice.`,
    },
    {
      atSchool: `${NEWER}\n\nI saw`,
      case: "its own last words, taken out again",
      kept: NEWER,
      over: [OLD, `${OLD} I saw`],
      text: OLD,
    },
    {
      atSchool: "Good 👍",
      case: "half an emoji alike",
      kept: "Good 👍\n\n👎",
      over: ["Good "],
      text: "Good 👎",
    },
  ])("over $case", ({ atSchool, kept, over, text }) => {
    expect(keepBoth({ atSchool, over, text })).toBe(kept);
  });
});
