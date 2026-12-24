import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { answerOnceWith } from "../_test-utils/answer-once-with";
import { askAboutCourse } from "./ask-about-course";
import { placeDocumentPoints } from "./place-document-points";
import { readDocumentPoints } from "./read-document-points";
import { sortTeamNeed } from "./sort-team-need";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const POLICY = `Money goes back in the first 30 days.
Store credit from day 31
to day 90. We say “sorry” first.
Above $2,000, a lead has to agree.`;

function readPolicy() {
  return readDocumentPoints({ need: "Refunds", pages: [{ text: POLICY, title: "Refund policy" }] });
}

function point(words: string, page = 1) {
  return { isAboutNeed: true, page, words };
}

function answer(attrs: object) {
  return { difference: null, lesson: 1, lessonWords: null, says: "nothing", ...attrs };
}

describe(readDocumentPoints, () => {
  it("keeps the page's own words, and drops what no page says", async () => {
    await answerOnceWith({
      points: [
        point("Money goes back in the first 30 days."),
        point('store credit from day 31 to day 90. We say "sorry" first.'),
        point("Above $2,000, a lead has to agree."),
        point("Gifts can be changed without the card"),
        point("Money goes back in the first 30 days.", 4),
      ],
    });

    const { data } = await readPolicy();

    expect(data.points.map(({ words }) => words)).toStrictEqual([
      "Money goes back in the first 30 days.",
      "Store credit from day 31\nto day 90. We say “sorry” first.",
      "Above $2,000, a lead has to agree.",
    ]);
  });

  it("reads again when a sentence with a number was passed over", async () => {
    const [first, last] = [
      point("Money goes back in the first 30 days."),
      point("Above $2,000, a lead has to agree."),
    ];

    await answerOnceWith({ points: [first] });
    await answerOnceWith({ points: [first, point("Store credit from day 31\nto day 90."), last] });

    const { data } = await readPolicy();
    const again = vi.mocked(generateText).mock.lastCall;

    expect(data.points).toHaveLength(3);
    expect(JSON.stringify(again?.[0].prompt)).toContain("Above $2,000, a lead has to agree.");
  });
});

describe(placeDocumentPoints, () => {
  const LESSONS = [
    { text: "Until day 90 they get store credit. After that, we repair it.", title: "The day" },
  ];

  const RULES = ["Store credit from day 31 to day 90.", "We repair after day 90.", "Call Leo."];

  async function place(rules: object[]) {
    await answerOnceWith({ rules });
    const { data } = await placeDocumentPoints({ language: "en", lessons: LESSONS, rules: RULES });
    return data.points;
  }

  it("believes a rule is taught only when the lesson has the words and every number", async () => {
    const points = await place([
      answer({ lessonWords: "Until day 90 they get store credit", rule: 1, says: "same" }),
      answer({ lessonWords: "After that, we repair it", rule: 2, says: "same" }),
      answer({ lessonWords: "Call Leo", rule: 3, says: "same" }),
    ]);

    // The first never says day 31, and nobody can find "Call Leo" there.
    expect(points).toStrictEqual([
      { lesson: 0, state: "missing", why: null },
      { lesson: 0, state: "taught", words: "After that, we repair it" },
      { lesson: 0, state: "missing", why: null },
    ]);
  });

  it("calls a rule missing when the model says nothing of it, or says it changed", async () => {
    const points = await place([
      answer({ difference: "The lesson says 60 days.", rule: 1, says: "different" }),
      answer({ lesson: 9, rule: 2, says: "same" }),
    ]);

    expect(points).toStrictEqual([
      { lesson: 0, state: "missing", why: "The lesson says 60 days." },
      { lesson: null, state: "missing", why: null },
      { lesson: null, state: "missing", why: null },
    ]);
  });
});

describe(askAboutCourse, () => {
  it("asks at most two things, each with an answer to pick", async () => {
    const question = { choices: ["We do", "The customer"], question: "Who pays?" };

    await answerOnceWith({
      questions: [{ choices: ["Yes"], question: "Is it long?" }, question, question, question],
    });

    const { data } = await askAboutCourse({ language: "en", need: "Refunds", rules: ["30 days"] });

    expect(data.questions).toStrictEqual([question, question]);
  });
});

describe(sortTeamNeed, () => {
  it("never picks what isn't there", async () => {
    await answerOnceWith({
      chapters: [7, 0],
      language: null,
      law: null,
      title: "Excel",
      way: "library",
    });

    const { data } = await sortTeamNeed({
      chapters: [{ course: "Excel", lessons: ["Sum a column"], title: "First sums" }],
      language: "en",
      laws: [],
      need: "use Excel",
    });

    expect(data).toStrictEqual({
      chapters: [],
      language: null,
      law: null,
      title: "Excel",
      way: "own",
    });
  });
});
