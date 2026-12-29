import { describe, expect, it } from "vitest";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { toolBrief, toolLesson } from "./_test-utils/tool-lesson";
import { type ToolWords, checkToolWords, dropBrokenScreens } from "./make-tool-lesson";

const run = { brief: toolBrief(), libraryInput: true };

const provenance = { generatedAt: new Date(), model: "test", promptVersion: "test", runId: "test" };

async function check(answer: unknown, tool: string | null = "codeRunner"): Promise<ToolWords> {
  const checked = await checkToolWords({ answer, brief: run.brief, tool });
  return { ...checked, answer, provenance, tool };
}

describe(checkToolWords, () => {
  it("turns a whole lesson into screens every app can read", async () => {
    const { problems, screens } = await check(toolLesson());

    expect(problems).toStrictEqual({ broken: [], weak: [] });

    expect(screens.map(({ kind }) => kind)).toStrictEqual([
      "hook",
      "explanation",
      "explanation",
      "activity",
      "activity",
      "check",
    ]);

    expect(
      screens.map(({ content, kind }) => safeParseStepContent(kind, content).success),
    ).toStrictEqual(screens.map(() => true));

    expect(screens[2]?.content).toMatchObject({
      drawn: { kind: "tool" },
      explore: { fields: { expectedOutput: "5" }, template: "codeRunner" },
    });
  });

  it("says which try nobody could solve, and leaves the lesson whole without it", async () => {
    const words = await check(toolLesson({ fields: { expectedOutput: "8" } }));

    expect(words.problems.broken).toStrictEqual([
      expect.stringMatching(/^practice\[1\]: .*expected output must be exactly what it prints/u),
    ]);

    const left = await dropBrokenScreens({ run, words });

    expect(left?.problems.broken).toStrictEqual([]);
    expect(left?.lesson?.practice).toHaveLength(1);
  });

  it("sends back a program no school's device can run, before anything runs it", async () => {
    const { problems } = await checkToolWords({
      answer: toolLesson({ fields: { language: "c" } }),
      brief: { ...run.brief, stage: "youngTeens" },
      tool: "codeRunner",
    });

    expect(problems.broken).toStrictEqual([
      expect.stringMatching(/^practice\[1\]: .*doesn't run at a school/u),
    ]);
  });

  it("gives up on the tool when no try is left", async () => {
    const [first] = toolLesson({ fields: { expectedOutput: "8" } }).practice.slice(1);
    const words = await check(toolLesson({ practice: first ? [first] : [] }));

    await expect(dropBrokenScreens({ run, words })).resolves.toBeNull();
  });

  it("works out a query's rows on the lesson's own tables", async () => {
    const [one] = toolLesson().practice;

    const { problems, screens } = await check(
      toolLesson({
        cases: [
          {
            after: "Both came out.",
            shows: { query: "SELECT name FROM people" },
            text: "Watch.",
            title: "Everyone",
            word: "2 names",
          },
        ],
        practice: one
          ? [
              {
                ...one,
                fields: { mistakes: [], solution: "SELECT name FROM people WHERE age > 30" },
              },
            ]
          : [],
        tables: [
          {
            columns: [
              { name: "name", type: "text" },
              { name: "age", type: "integer" },
            ],
            name: "people",
            rows: [
              ["Ana", 31],
              ["Leo", 8],
            ],
          },
        ],
      }),
      "sqlPlayground",
    );

    expect(problems.broken).toStrictEqual([]);
    expect(screens[3]?.content).toMatchObject({ fields: { expected: { rows: [["Ana"]] } } });
  });
});
