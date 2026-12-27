import { act } from "@testing-library/react";
import {
  activityContentFixtures,
  engineModeFixtures,
  programInputFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectVerdict, focusOn, openActivity, press } from "../_test-utils/activity-player";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { runProgram } from "../activities/_sandbox/run-program";
import { REGEX_TIME_LIMIT_MS } from "../activities/_sandbox/sandbox-host";
import { type ActivityHintOutcome, type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep } from "../preview/preview-steps";

const javascriptRunner = {
  ...activityContentFixtures.codeRunner,
  fields: {
    editableLines: [2],
    expectedOutput: "[ 2, 4, 6 ]",
    language: "javascript",
    mistakes: [{ feedback: "map returns a new array.", output: "[ 1, 2, 3 ]" }],
    solution:
      "const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n * 2);\nconsole.log(doubled);",
    starterCode:
      "const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n);\nconsole.log(doubled);",
  },
  prompt: "Double every number.",
};

const runawayPatternTester = {
  ...activityContentFixtures.patternTester,
  fields: {
    ...activityContentFixtures.patternTester.fields,
    shouldMatch: ["aab"],
    shouldNotMatch: ["a".repeat(30)],
    solution: "^a+b$",
    task: "Match a's that end in b.",
  },
};

const BACKTRACKS_WITHOUT_END = `${"a*".repeat(10)}b`;

function editableLine(line: number) {
  return page.getByRole("textbox", { name: `Line ${line}, yours to edit` });
}

const nextLine = () => page.getByRole("button", { name: "Next line" });
const testIt = () => page.getByRole("button", { name: "Test it" });

describe("computing activities", () => {
  it("completes the lesson after checking the final Python activity", async () => {
    const lesson = buildLesson([activityStep({ content: activityContentFixtures.codeRunner })], {
      summary: { ideas: [{ text: "Python ranges stop before the end value." }], shape: "hub" },
    });

    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText("range stops before its end.")).toBeVisible();

    await editableLine(2).fill("for n in range(1, 101):");

    // What the last program printed goes, so the screen only ever shows the code above it.
    await expect.element(page.getByText("range stops before its end.")).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText("5050", { exact: true })).toBeVisible();

    await expectVerdict("Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("main").getByRole("heading", { name: "Lesson map" }))
      .toBeVisible();

    expect(adapters.completeLesson).not.toHaveBeenCalled();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    expect(adapters.completeLesson).toHaveBeenCalledOnce();
  });

  it("never checks matching output if the program then throws", async () => {
    const content = {
      ...javascriptRunner,
      fields: {
        ...javascriptRunner.fields,
        starterCode: 'console.log("[ 2, 4, 6 ]");\nthrow Error("broken");',
      },
    };

    openActivity({ content, template: "codeRunner" });
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText("Error: broken")).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Run" })).toBeEnabled();
    expect(page.getByText("Correct!").query()).toBeNull();
  });

  it("offers a hint on repeated stalls, skips duplicates and records a neutral reveal for retry", async () => {
    const lesson = buildLesson([activityStep({ content: javascriptRunner })]);

    const hint = vi
      .fn<NonNullable<LessonPlayerAdapters["hint"]>>()
      .mockResolvedValueOnce({ status: "alreadyAsked" })
      .mockResolvedValueOnce({ focus: null, status: "hinted", text: "Look at the array." })
      .mockResolvedValueOnce({
        focus: { index: 2, kind: "line" },
        status: "hinted",
        text: "Double each item.",
      });

    const adapters = buildAdapters(lesson, { hint });
    renderLessonPlayer({ adapters, lesson });
    const ask = page.getByRole("button", { exact: true, name: "Hint" });
    const run = page.getByRole("button", { exact: true, name: "Run" });
    await run.click();

    await expect.element(page.getByText("map returns a new array.")).toBeVisible();

    await run.click();

    await expect.poll(() => document.querySelector("[data-slot=hint-offer]")).not.toBeNull();
    expect(hint).not.toHaveBeenCalled();

    await ask.click();

    expect(hint.mock.calls[0]?.[0].work).toMatchObject({ run: { stop: "done" } });

    await ask.click();

    await expect.element(page.getByText("Look at the array.")).toBeVisible();

    await editableLine(2).fill("const doubled = numbers;");

    expect(page.getByText("Look at the array.").query()).toBeNull();

    await ask.click();

    await expect.element(page.getByText("Double each item.")).toBeVisible();

    expect(hint.mock.calls[2]?.[0]).toMatchObject({
      previousHint: "Look at the array.",
      work: { edits: [{ line: 2, text: "const doubled = numbers;" }], kind: "code", run: null },
    });

    expect(new Set(hint.mock.calls.map(([input]) => input.requestId)).size).toBe(3);

    await page.getByRole("button", { exact: true, name: "Solution" }).click();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
    expect(page.getByText("Not quite", { exact: true }).query()).toBeNull();

    expect(adapters.checkStep).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { answer: { kind: "revealed" }, kind: "activity" } }),
    );

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(editableLine(2)).toBeEnabled();
    await expect.element(ask).toBeVisible();
  });

  it("drops a hint that arrives after a match", async () => {
    const lesson = buildLesson([activityStep({ content: javascriptRunner })]);
    const delayed = Promise.withResolvers<ActivityHintOutcome>();
    const adapters = buildAdapters(lesson, { hint: () => delayed.promise });
    renderLessonPlayer({ adapters, lesson });
    await page.getByRole("button", { exact: true, name: "Hint" }).click();
    await editableLine(2).fill("const doubled = numbers.map((n) => n * 2);");
    await page.getByRole("button", { name: "Run" }).click();
    await expectVerdict("Correct!");

    await act(async () => {
      delayed.resolve({ focus: null, status: "hinted", text: "Old work" });
      await delayed.promise;
    });

    expect(page.getByText("Old work").query()).toBeNull();
  });

  it("drops a hint after an edit and counts a match only after a hint the learner saw", async () => {
    const lesson = buildLesson([activityStep({ content: javascriptRunner })]);
    const delayed = Promise.withResolvers<ActivityHintOutcome>();

    const hint = vi
      .fn<NonNullable<LessonPlayerAdapters["hint"]>>()
      .mockReturnValueOnce(delayed.promise)
      .mockResolvedValueOnce({ focus: null, status: "hinted", text: "Look at each item." });

    const track = vi.fn();
    const adapters = buildAdapters(lesson, { hint });
    renderLessonPlayer({ adapters, lesson, track });
    const ask = page.getByRole("button", { exact: true, name: "Hint" });
    await ask.click();
    await editableLine(2).fill("const doubled = numbers;");

    await act(async () => {
      delayed.resolve({ focus: null, status: "hinted", text: "Old work" });
      await delayed.promise;
    });

    expect(page.getByText("Old work").query()).toBeNull();

    expect(track).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: "Activity Hint Shown" }),
    );

    await ask.click();

    await expect.element(page.getByText("Look at each item.")).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Solution" })).toBeVisible();

    await editableLine(2).fill("const doubled = numbers.map((n) => n * 2);");
    await page.getByRole("button", { name: "Run" }).click();
    await expectVerdict("Correct!");

    expect(adapters.checkStep).toHaveBeenCalledWith(expect.objectContaining({ usedHelp: true }));

    const properties = { lesson_id: lesson.id, template: "codeRunner" };

    expect(track).toHaveBeenCalledWith({ name: "Activity Self Checked", properties });
    expect(track).toHaveBeenCalledWith({ name: "Activity Matched After Hint", properties });
  });

  it("sends the SQL query and rows and can show the solution after a miss", async () => {
    const lesson = buildLesson([activityStep({ content: activityContentFixtures.sqlPlayground })]);

    const hint = vi
      .fn<NonNullable<LessonPlayerAdapters["hint"]>>()
      .mockResolvedValue({ status: "failed" });

    const adapters = buildAdapters(lesson, { hint });
    renderLessonPlayer({ adapters, lesson });
    await page.getByRole("textbox", { name: "Query" }).fill("SELECT 1 AS n");
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByRole("columnheader", { exact: true, name: "n" })).toBeVisible();

    expect(page.getByText("Expected result, in this order").query()).toBeNull();

    await page.getByRole("button", { exact: true, name: "Hint" }).click();

    await expect.element(page.getByText(/couldn’t get a hint/u)).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Hint" }).click();

    expect(page.getByText(/couldn’t get a hint/u).query()).toBeNull();

    expect(hint.mock.calls[0]?.[0].work).toStrictEqual({
      kind: "sql",
      query: "SELECT 1 AS n",
      run: { columns: ["n"], error: null, rows: [[1]] },
    });

    await page.getByRole("button", { exact: true, name: "Solution" }).click();

    await expect
      .element(page.getByRole("textbox", { name: "Query" }))
      .toHaveValue(activityContentFixtures.sqlPlayground.fields.solution);

    await expect.element(page.getByText("Expected result, in this order")).toBeVisible();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeEnabled();
  });

  it("code tracer: a wrong value stays open, and the right one runs its line", async () => {
    openActivity({ template: "codeTracer" });
    await nextLine().click();
    await nextLine().click();

    await expect.element(page.getByText("What will mid be on pass 3?")).toBeVisible();
    await expect.element(nextLine()).not.toBeInTheDocument();

    await page.getByRole("button", { exact: true, name: "5" }).click();

    await expect.element(page.getByText("What will mid be on pass 3?")).toBeVisible();
    expect(page.getByText("Correct!").query()).toBeNull();

    await page.getByRole("button", { exact: true, name: "6" }).click();
    await expectVerdict("Correct!");

    await expect.element(page.getByText(/mid is 6/u)).toBeInTheDocument();
  });

  it("code tracer: the lines after the last question run before it's judged", async () => {
    const { fields } = activityContentFixtures.codeTracer;

    openActivity({
      content: {
        ...activityContentFixtures.codeTracer,
        fields: { ...fields, trace: [...fields.trace, ...fields.trace.slice(-1)] },
      },
      template: "codeTracer",
    });

    await nextLine().click();
    await nextLine().click();
    await page.getByRole("button", { exact: true, name: "6" }).click();

    await expect.element(nextLine()).toBeVisible();
    expect(page.getByText("Correct!").query()).toBeNull();

    await nextLine().click();
    await expectVerdict("Correct!");
  });

  it("code tracer: marks each input line as the step that reads it runs", async () => {
    openActivity({ content: programInputFixtures.codeTracer, template: "codeTracer" });
    const rows = page.getByRole("list", { name: "Input" }).getByRole("listitem");

    await expect.element(rows.nth(0)).not.toHaveTextContent("Read");

    await nextLine().click();

    await expect.element(rows.nth(0)).toHaveTextContent("teaRead on this step");
    await expect.element(rows.nth(1)).not.toHaveTextContent("Read");

    await nextLine().click();

    await expect.element(rows.nth(0)).toHaveTextContent("teaRead");
    await expect.element(rows.nth(1)).toHaveTextContent("3Read on this step");
  });

  it("code runner: the program reads the input the activity gives it", async () => {
    openActivity({ content: programInputFixtures.codeRunner, template: "codeRunner" });

    await expect.element(page.getByText(/^tea\s3$/u)).toBeVisible();

    await editableLine(3).fill('print(f"{quantity} x {product}")');
    await page.getByRole("button", { name: "Run" }).click();
    await expectVerdict("Correct!");
  });

  it("SQL playground: the right query returns the expected rows", async () => {
    const lesson = buildLesson([activityStep({ content: activityContentFixtures.sqlPlayground })]);

    const adapters = buildAdapters(lesson, {
      hint: async () => ({ focus: null, status: "hinted", text: "Check the continent." }),
    });

    renderLessonPlayer({ adapters, lesson });
    await page.getByRole("button", { exact: true, name: "Hint" }).click();

    await expect.element(page.getByText("Check the continent.")).toBeVisible();

    await page
      .getByRole("textbox", { name: "Query" })
      .fill(activityContentFixtures.sqlPlayground.fields.solution);

    await page.getByRole("button", { name: "Run" }).click();

    await expectVerdict("Correct!");

    expect(adapters.checkStep).toHaveBeenCalledWith(expect.objectContaining({ usedHelp: true }));
  });

  it.each([
    {
      message: "The query returned too many rows. Is a join missing its condition?",
      query: "SELECT a.name FROM countries a, countries b, countries c, countries d;",
      reason: "too many rows",
    },
    {
      message: "Select fewer columns or give them shorter names.",
      query: `SELECT ${Array.from({ length: 67 }, () => "*").join(",")} FROM countries`,
      reason: "too many columns",
    },
    {
      message: "Select fewer columns or give them shorter names.",
      query: `SELECT 1 AS "${"x".repeat(2001)}" WHERE 0`,
      reason: "a long column name even with no rows",
    },
  ])("SQL playground: a result with $reason says what to change", async ({ message, query }) => {
    openActivity({ template: "sqlPlayground" });

    await page.getByRole("textbox", { name: "Query" }).fill(query);
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText(message)).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Run" })).toBeEnabled();
  });

  it("pattern tester: a formula says what to fix, and is right the way the lesson writes it", async () => {
    openActivity({ content: engineModeFixtures.patternTester.algebra, template: "patternTester" });
    const formula = page.getByRole("textbox", { name: "Your formula" });

    await expect.element(formula).toHaveAttribute("placeholder", "2p + 1");
    await expect.element(testIt()).toBeDisabled();

    await formula.fill("5(p + 2");
    await testIt().click();

    await expect
      .element(page.getByText("Close the bracket, then test it again.").first())
      .toBeVisible();

    await formula.fill("5(x + 2)");
    await testIt().click();

    await expect.element(page.getByText("There’s no x in this task. Use p.").first()).toBeVisible();

    await formula.fill("5p + 2");
    await testIt().click();

    await expect.element(page.getByText(/^With p = .* it should give/u).first()).toBeVisible();

    await formula.fill("5(p + 2)");
    await testIt().click();
    await expectVerdict("Correct!");
  });
});

describe("computing activities with a keyboard or a runaway program", () => {
  it("pattern tester: Enter on a symbol button types it at the cursor", async () => {
    openActivity({ template: "patternTester" });
    const pattern = page.getByRole("textbox", { name: "Your pattern" });
    await focusOn(pattern);
    await focusOn(page.getByRole("button", { name: "Start of the text" }));
    await press("Enter");

    await expect.element(pattern).toHaveValue("^");

    await focusOn(page.getByRole("button", { name: "Any digit" }));
    await press("Enter");

    await expect.element(pattern).toHaveValue(String.raw`^\d`);
    await expect.element(pattern).toHaveFocus();

    // `{{` types a literal `{`: a single one starts a key name in userEvent's syntax.
    await userEvent.keyboard(String.raw`{{5}(-\d{{4})?$`);

    await focusOn(testIt());
    await press("Enter");
    await expectVerdict("Correct!");
  });

  it("code runner: an endless loop stops at the time limit", async () => {
    const endless = {
      ...javascriptRunner,
      fields: {
        ...javascriptRunner.fields,
        starterCode: 'let n = 0;\nwhile (true) { n += 1; }\nconsole.log("counted to " + n);',
      },
    };

    openActivity({ content: endless, template: "codeRunner" });
    await page.getByRole("button", { name: "Run" }).click();

    await expect
      .element(page.getByText("Stopped after 3 seconds. Is there a loop that never ends?"))
      .toBeVisible();

    await editableLine(2).fill("while (n < 3) { n += 1; }");
    await focusOn(editableLine(2));
    await press("Enter");

    await expect.element(page.getByText("counted to 3", { exact: true }).first()).toBeVisible();
  });

  it("code runner: a run that misses names its first wrong line until the next edit", async () => {
    openActivity({ content: javascriptRunner, template: "codeRunner" });
    const hint = "Output line 1 is [ 3, 6, 9 ], but [ 2, 4, 6 ] is expected.";

    await editableLine(2).fill("const doubled = numbers.map((n) => n * 3);");
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByRole("status").getByText(hint)).toBeVisible();

    await editableLine(2).fill("const doubled = numbers.map((n) => n * 4);");

    expect(page.getByText(hint).query()).toBeNull();
  });

  it("pattern tester: a pattern that backtracks without end stops at the time limit, and the next one answers at once", async () => {
    openActivity({ content: runawayPatternTester, template: "patternTester" });
    const pattern = page.getByRole("textbox", { name: "Your pattern" });
    const cantRun = page.getByText("Don’t repeat a repeating group").first();

    await pattern.fill(BACKTRACKS_WITHOUT_END);
    await testIt().click();

    await expect.element(cantRun, { timeout: REGEX_TIME_LIMIT_MS * 3 }).toBeVisible();

    const started = performance.now();
    await pattern.fill("^a+b$");
    await testIt().click();
    await expectVerdict("Correct!");

    const printed = await runProgram({ code: 'console.log("ok")', language: "javascript" });

    expect(printed.output).toBe("ok\n");
    expect(performance.now() - started).toBeLessThan(REGEX_TIME_LIMIT_MS);
  });

  it("pattern tester: a pattern the device couldn't try is never marked, and tests on the next press", async () => {
    openActivity({ content: runawayPatternTester, template: "patternTester" });
    await page.getByRole("textbox", { name: "Your pattern" }).fill("^a+b$");

    class BlockedWorker extends Worker {
      constructor() {
        super("data:text/javascript,throw new Error('blocked')");
      }
    }

    vi.stubGlobal("Worker", BlockedWorker);
    await testIt().click();

    await expect.element(page.getByText("Something went wrong. Please try again.")).toBeVisible();

    vi.unstubAllGlobals();
    await testIt().click();
    await expectVerdict("Correct!");
  });
});
