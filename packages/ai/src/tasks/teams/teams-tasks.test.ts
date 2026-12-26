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
  return { isAboutNeed: true, opening: null, page, words };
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

  it("asks once more about a number nobody listed, and only about that", async () => {
    await answerOnceWith({ points: [point("Money goes back in the first 30 days.")] });

    await answerOnceWith({
      points: [point("Above $2,000, a lead has to agree."), point("a lead has to agree.")],
    });

    const { data } = await readPolicy();
    const again = vi.mocked(generateText).mock.lastCall;

    expect(data.points.map(({ words }) => words)).toStrictEqual([
      "Money goes back in the first 30 days.",
      "Above $2,000, a lead has to agree.",
    ]);

    expect(JSON.stringify(again?.[0].prompt)).toContain("Above $2,000, a lead has to agree.");
  });

  it("gives an item of a list the words its sentence starts with", async () => {
    const text = "Never leave without:\n- the keys\n- the signed paper";

    await answerOnceWith({
      points: [
        { ...point("the keys"), opening: "Never leave without:" },
        { ...point("the signed paper"), opening: "Always take" },
      ],
    });

    const { data } = await readDocumentPoints({ need: "Doors", pages: [{ text, title: "Doors" }] });

    expect(data.points.map(({ words }) => words)).toStrictEqual([
      "Never leave without: … the keys",
      "the signed paper",
    ]);
  });

  it("takes the page's own words when a copy has a slip, never when a number changed", async () => {
    const text =
      "Keep hot food above 60 degrees for six hours at the most, and then throw it away.";

    await answerOnceWith({
      points: [
        point("Keep hot food over 60 degrees for six hours at the most, and then throw it away."),
        point("Keep hot food above 50 degrees for six hours at the most, and then throw it away."),
      ],
    });

    const { data } = await readDocumentPoints({ need: "Food", pages: [{ text, title: "Food" }] });

    expect(data.points.map(({ words }) => words)).toStrictEqual([text.replace(/\.$/u, "")]);
  });
});

async function placeOne({
  lessonWords,
  rule,
  text,
}: Record<"lessonWords" | "rule" | "text", string>) {
  await answerOnceWith({ rules: [answer({ lessonWords, rule: 1, says: "same" })] });

  const { data } = await placeDocumentPoints({
    language: "en",
    lessons: [{ text, title: "One" }],
    rules: [rule],
  });

  return data.points[0]?.state;
}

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

  it("never takes an article's number for something a lesson has to say", async () => {
    await expect(
      placeOne({
        lessonWords: "Open at 9 and count 2000 dollars",
        rule: "4.8.10 Under § 260.6(a)(2), 14 CFR 374.3 and art. 5, open at 9:00 and count $2,000.00.",
        text: "Open at 9 and count 2000 dollars.",
      }),
    ).resolves.toBe("taught");
  });

  it.each([
    ["Refunds close at 5 pm, and at 9:30 pm on Fridays.", "Fecham às 17h, e às 21h30 na sexta."],
    ["Sign before 19:00.", "Sign before 7 p.m."],
    ["No máximo 02 visitantes.", "Entram 2 visitantes."],
    ["Above $2,000, a lead has to agree.", "Au-delà de 2 000 $, un responsable valide."],
    ["Above ¥15,000, a lead has to agree.", "1.5万円を超える場合はリーダーが承認します。"],
    ["We insure up to 28 million euros.", "보험 한도는 2,800만 유로입니다."],
  ])("knows the numbers of a rule in another language's lesson: %s", async (rule, text) => {
    await expect(placeOne({ lessonWords: text, rule, text })).resolves.toBe("taught");
  });

  it("still misses a time or an amount that changed on the way to another language", async () => {
    const text = "Fecham às 18h. Acima de 20.000, um líder concorda.";

    await expect(
      placeOne({ lessonWords: text, rule: "Refunds close at 5 pm.", text }),
    ).resolves.toBe("missing");

    await expect(
      placeOne({ lessonWords: text, rule: "Above $2,000, a lead has to agree.", text }),
    ).resolves.toBe("missing");
  });

  it("finds a rule's words in another lesson than the one the model named", async () => {
    await answerOnceWith({
      rules: [answer({ lesson: 1, lessonWords: "Call Leo", rule: 1, says: "same" })],
    });

    const { data } = await placeDocumentPoints({
      language: "en",
      lessons: [...LESSONS, { text: "Call Leo.", title: "Who decides" }],
      rules: ["Call Leo."],
    });

    expect(data.points).toStrictEqual([{ lesson: 1, state: "taught", words: "Call Leo" }]);
  });

  it("takes a rule and its exception from two screens, only when both are there", async () => {
    const half = "Missing a visit costs half of the next one.";
    const exception = "Pregnant people are the exception: they pay nothing.";
    const lessonWords = `${half} ${exception}`;
    const rule = "Whoever misses it pays half of the next visit, except pregnant people.";
    const between = "Ana calls the desk on Monday morning and asks what she has to pay this time.";

    await expect(
      placeOne({ lessonWords, rule, text: [half, between, exception].join("\n") }),
    ).resolves.toBe("taught");

    await expect(placeOne({ lessonWords, rule, text: [half, between].join("\n") })).resolves.toBe(
      "missing",
    );
  });

  it("never takes an answer the course calls wrong for what it teaches", async () => {
    const text = "How many days?\n✗ Sixty days\n✓ Ninety days";
    const rule = "They have some days.";

    await expect(placeOne({ lessonWords: "Sixty days", rule, text })).resolves.toBe("missing");
    await expect(placeOne({ lessonWords: "✓ Ninety days", rule, text })).resolves.toBe("taught");

    // Wrong as the first thing to do, and still what the lesson says.
    await expect(
      placeOne({
        lessonWords: "Call your lead",
        rule: "Call your lead.",
        text: "Call your lead.\nWhat comes first?\n✓ Stop the machine\n✗ Call your lead",
      }),
    ).resolves.toBe("taught");
  });

  it.each([
    [
      "May we leave a caller waiting for long? Never",
      "May we leave a caller waiting for long?\n✗ Never\n✓ Two minutes at most",
    ],
    [
      "May we leave a caller waiting for long? Never",
      "May we leave a caller waiting for long?\n✓ Two minutes at most\n✗ Never",
    ],
    ["Open the box? No", "Open the box?\nA parcel came wet.\n✓ Yes\n✗ No\nNow sign for it."],
    [
      "May a customer get their money back without a receipt? Yes",
      "May a customer get their money back without a receipt?\n✓ No\n✗ Yes",
    ],
    [
      "What do they get? Store credit",
      "What do they get?\n✓ Money\n✗ Store credit\nStore credit cards are in the drawer.",
    ],
  ])(
    "never takes a question with its wrong answer for what it teaches: %s",
    async (quote, text) => {
      const rule = "Keep callers happy.";

      await expect(placeOne({ lessonWords: quote, rule, text })).resolves.toBe("missing");
    },
  );

  it.each([
    [
      "May a customer get their money back without a receipt? No",
      "May a customer get their money back without a receipt?\n✗ Yes\n✓ No",
    ],
    [
      "May a customer get their money back without a receipt?\n✓ No",
      "May a customer get their money back without a receipt?\n✗ Yes\n✓ No",
    ],
    [
      "Who has to sign for a parcel that arrives wet? The driver",
      "Who has to sign for a parcel that arrives wet?\n✗ Anyone\n✓ The driver",
    ],
  ])(
    "takes a question with its right answer, wherever the wrong one stands: %s",
    async (quote, text) => {
      const rule = "A receipt or a signature first.";

      await expect(placeOne({ lessonWords: quote, rule, text })).resolves.toBe("taught");
    },
  );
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
      conversation: null,
      language: null,
      law: null,
      lessons: [],
      title: "Excel",
      way: "own",
    });
  });

  it("gives a visitor a conversation that's there, or a course", async () => {
    const asked = {
      chapters: [],
      conversations: ["The sofa arrived torn"],
      language: "en",
      laws: [],
      need: "calm angry customers",
    };

    const answered = {
      chapters: [],
      language: null,
      law: null,
      lessons: [],
      title: "Calm an angry customer",
      way: "conversation",
    };

    await answerOnceWith({ ...answered, conversation: 1 });

    await expect(sortTeamNeed(asked)).resolves.toMatchObject({ data: { conversation: 0 } });

    await answerOnceWith({ ...answered, conversation: 4, lessons: ["Let them finish"] });

    await expect(sortTeamNeed(asked)).resolves.toMatchObject({
      data: { conversation: null, lessons: ["Let them finish"], way: "own" },
    });
  });
});
