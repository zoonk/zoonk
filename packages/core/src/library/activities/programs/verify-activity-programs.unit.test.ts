import {
  activityContentFixtures as fixtures,
  programInputFixtures,
  writtenPracticeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { assert, describe, expect, it } from "vitest";
import { checkActivityAnswer } from "../activity-answers";
import { type ActivityStepContent, activityContentSchema } from "../activity-templates";
import { validateWrittenActivity } from "../validate-activity";
import { verifyActivityPrograms } from "./verify-activity-programs";

function content(value: object): ActivityStepContent {
  return activityContentSchema.parse(value);
}

function withFields<TFixture extends { fields: object }>(fixture: TFixture, fields: object) {
  return content({ ...fixture, fields: { ...fixture.fields, ...fields } });
}

function writtenFixture(name: keyof typeof writtenPracticeFixtures) {
  const practice = validateWrittenActivity(writtenPracticeFixtures[name]);
  assert(practice.ok);
  return practice.content;
}

const javascriptRunner = withFields(fixtures.codeRunner, {
  expectedOutput: "[ 2, 4, 6 ]",
  language: "javascript",
  mistakes: [],
  solution:
    "const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n * 2);\nconsole.log(doubled);",
  starterCode:
    "const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n);\nconsole.log(doubled);",
});

const pythonTracer = withFields(fixtures.codeTracer, {
  code: "total = 0\nfor n in [2, 3]:\n    total += n\nprint(total)",
  language: "python",
  pauses: [
    {
      options: [
        { id: "a", text: "3" },
        { id: "b", text: "5" },
      ],
      question: "What's the total after the second pass?",
      step: 2,
      variable: "total",
    },
  ],
  trace: [
    { line: 1, values: [{ name: "total", value: 0 }] },
    {
      line: 3,
      values: [
        { name: "n", value: 2 },
        { name: "total", value: 2 },
      ],
    },
    {
      line: 3,
      values: [
        { name: "n", value: 3 },
        { name: "total", value: 5 },
      ],
    },
  ],
  watch: ["total", "n"],
});

const pythonDivisionTrace = (value: number | string) =>
  withFields(fixtures.codeTracer, {
    code: "result = 20\nresult = (7 + 3) / 2 * 4\nprint(result)",
    language: "python",
    pauses: [
      {
        options: [
          { id: "a", text: "20" },
          { id: "b", text: "20.0" },
        ],
        question: "What does Python print?",
        step: 1,
        variable: "result",
      },
    ],
    trace: [
      { line: 1, values: [{ name: "result", value: 20 }] },
      { line: 2, values: [{ name: "result", value }] },
    ],
    watch: ["result"],
  });

const productRunner = content(programInputFixtures.codeRunner);
const productTracer = content(programInputFixtures.codeTracer);

async function findIssues(contents: Parameters<typeof verifyActivityPrograms>[0]) {
  const verified = await verifyActivityPrograms(contents);
  return verified.map(({ issues }) => issues);
}

/** One gap with one wrong piece. */
function gapStep(code: string, answer: string, other: string) {
  return {
    answer: [answer],
    ask: "Finish it.",
    code,
    others: [{ line: "Look again.", text: other }],
    tell: "One part is missing.",
    why: "It works now.",
  };
}

describe(verifyActivityPrograms, () => {
  it("runs programs on the input lines a lesson gives, as a terminal shows them", async () => {
    const promptRunner = withFields(javascriptRunner, {
      expectedOutput: "Hi Ana\nnull",
      input: ["Ana"],
      solution: 'console.log("Hi " + prompt("Name?"));\nconsole.log(prompt("Again?"));',
      starterCode: 'console.log("Hello " + prompt("Name?"));\nconsole.log(prompt("Again?"));',
    });

    const [runner, tracer, javascript, withoutInput] = await findIssues([
      productRunner,
      productTracer,
      promptRunner,
      withFields(productRunner, { input: [] }),
    ]);

    expect([runner, tracer, javascript]).toStrictEqual([[], [], []]);

    expect(withoutInput).toStrictEqual([
      expect.objectContaining({ code: "programFails", path: "fields.solution" }),
    ]);

    expect(withoutInput?.[0]?.message).toMatch(/EOFError/u);
  });

  it("holds back a trace that ends before the program reads its input, since nothing would show as read", async () => {
    const [issues] = await findIssues([
      withFields(productTracer, {
        code: 'total = 3\ntotal = total * 2\nproduct = input("Product: ")',
        input: ["tea"],
        pauses: [{ ...programInputFixtures.codeTracer.fields.pauses[0], step: 1 }],
        trace: [
          { line: 1, values: [{ name: "total", value: 3 }] },
          { line: 2, values: [{ name: "total", value: 6 }] },
        ],
        watch: ["total"],
      }),
    ]);

    expect(issues?.map((item) => item.message)).toContainEqual(
      expect.stringMatching(/reads 1 input line, but the trace's steps read 0 input lines/u),
    );
  });

  it("holds back a trace that skips a step reading input, since the screen marks lines read from the steps", async () => {
    const [issues] = await findIssues([
      withFields(productTracer, {
        pauses: [
          {
            options: [
              { id: "a", text: "6" },
              { id: "b", text: "33" },
            ],
            question: "What's the total?",
            step: 1,
            variable: "total",
          },
        ],
        trace: [
          { line: 1, values: [{ name: "product", value: "tea" }] },
          { line: 3, values: [{ name: "total", value: 6 }] },
        ],
      }),
    ]);

    expect(issues).toStrictEqual([
      expect.objectContaining({ code: "answerMismatch", path: "fields.trace.1" }),
    ]);

    expect(issues?.[0]?.message).toMatch(/has read 2 input lines, but the steps up to it read 1/u);
  });

  it("holds back a built-up program that ends on nothing, and a piece no learner could tell is wrong", async () => {
    const runner = (...steps: ReturnType<typeof gapStep>[]) =>
      withFields(javascriptRunner, { steps });

    const [silent, long, sameNumbers, sameSamples] = await findIssues([
      runner(gapStep("if (5 ____ 3) console.log(5)", "<", ">")),
      runner(gapStep("for (let n = 0; n < ____; n += 1) console.log(n)", "90", "3")),
      withFields(writtenFixture("taxiFare"), { steps: [gapStep("2 * ____ + 4", "km", "(km)")] }),
      withFields(writtenFixture("lockerCodes"), {
        steps: [gapStep(String.raw`^____\d\d$`, "[A-Z]", "[A-YZ]")],
      }),
    ]);

    const messages = [silent, long, sameNumbers, sameSamples].map((issues) => issues?.[0]?.message);

    expect(messages).toStrictEqual([
      expect.stringMatching(/shows nothing/u),
      expect.stringMatching(/more than a phone's screen/u),
      expect.stringMatching(/shows the same as the right piece/u),
      expect.stringMatching(/shows the same as the right piece/u),
    ]);
  });

  it("passes code activities whose answers match real runs, and skips other templates", async () => {
    await expect(
      findIssues([
        content(fixtures.codeTracer),
        content(fixtures.sqlPlayground),
        javascriptRunner,
        content(fixtures.timeline),
      ]),
    ).resolves.toStrictEqual([[], [], [], []]);
  });

  it("passes Python programs and traces that match their runs, and holds back a trace that loops without end", async () => {
    await expect(
      findIssues([
        content(fixtures.codeRunner),
        pythonTracer,
        withFields(pythonTracer, {
          code: "total = 0\nfor n in [2, 3]:\n    total += n\nwhile True:\n    pass",
        }),
      ]),
    ).resolves.toStrictEqual([
      [],
      [],
      [
        {
          code: "programFails",
          message: "The code runs more than 1000 lines; trace a shorter program",
          path: "fields.code",
        },
      ],
    ]);
  });

  it("holds back a code runner whose expected output isn't what the solution prints", async () => {
    const [issues] = await findIssues([
      withFields(javascriptRunner, { expectedOutput: "[2, 4, 6]" }),
    ]);

    expect(issues).toStrictEqual([
      {
        code: "answerMismatch",
        message: String.raw`The solution prints "[ 2, 4, 6 ]\n"; the expected output must be exactly what it prints`,
        path: "fields.expectedOutput",
      },
    ]);
  });

  it("uses the Python float as printed, including in the prediction answer", async () => {
    const correct = pythonDivisionTrace("20.0");

    await expect(findIssues([pythonDivisionTrace(20), correct])).resolves.toStrictEqual([
      [
        {
          code: "answerMismatch",
          message: "Step 2 is line 2 and shows result = 20, but running the code, it's 20.0 there",
          path: "fields.trace.1",
        },
      ],
      [],
    ]);

    expect(checkActivityAnswer(correct, { kind: "assignment", pairs: { 0: "b" } })).toBe(true);
    expect(checkActivityAnswer(correct, { kind: "assignment", pairs: { 0: "a" } })).toBe(false);
  });

  it("holds back a code runner whose solution fails or whose starter code already works", async () => {
    const [failing, alreadyRight] = await findIssues([
      withFields(javascriptRunner, {
        solution:
          "const numbers = [1, 2, 3];\nconst doubled = numbers.mapp((n) => n * 2);\nconsole.log(doubled);",
      }),
      withFields(javascriptRunner, {
        starterCode:
          "const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n + n);\nconsole.log(doubled);",
      }),
    ]);

    expect(failing).toStrictEqual([
      expect.objectContaining({ code: "programFails", path: "fields.solution" }),
    ]);

    expect(failing?.[0]?.message).toMatch(/^The solution fails on line 2: TypeError/u);

    expect(alreadyRight).toStrictEqual([
      expect.objectContaining({ code: "missingInteraction", path: "fields.starterCode" }),
    ]);
  });

  it("points at the first trace step a real run doesn't reach with those values", async () => {
    const wrongValue = structuredClone(fixtures.codeTracer);

    wrongValue.fields.trace[2] = {
      line: 3,
      values: [
        { name: "lo", value: 4 },
        { name: "mid", value: 4 },
      ],
    };

    const staleValue = structuredClone(fixtures.codeTracer);
    staleValue.fields.code = staleValue.fields.code.replace("hi = 7", "hi = 9");

    const [wrong, stale] = await findIssues([content(wrongValue), content(staleValue)]);

    expect(wrong).toStrictEqual([
      {
        code: "answerMismatch",
        message: "Step 3 is line 3 and shows mid = 4, but running the code, it's 5 there",
        path: "fields.trace.2",
      },
    ]);

    expect(stale).toStrictEqual([
      expect.objectContaining({ code: "answerMismatch", path: "fields.trace.0" }),
    ]);
  });

  it("holds back a SQL solution that fails or returns other rows than expected", async () => {
    const rounded = structuredClone(fixtures.sqlPlayground);

    rounded.fields.solution =
      "SELECT name, pop_millions / 1000.0 AS pop_millions FROM countries WHERE continent = 'Asia' AND pop_millions > 200 ORDER BY pop_millions DESC;";

    const [wrongRows, failing] = await findIssues([
      content(rounded),
      withFields(fixtures.sqlPlayground, { solution: "SELECT name FROM nowhere;" }),
    ]);

    expect(wrongRows).toStrictEqual([
      {
        code: "answerMismatch",
        message:
          'The solution returns columns ["name","pop_millions"] and rows [["India",1.451],["China",1.419],["Indonesia",0.283]]; the expected result must match it exactly',
        path: "fields.expected",
      },
    ]);

    expect(failing).toStrictEqual([
      {
        code: "programFails",
        message: "The solution query fails: no such table: nowhere",
        path: "fields.solution",
      },
    ]);
  });
});
