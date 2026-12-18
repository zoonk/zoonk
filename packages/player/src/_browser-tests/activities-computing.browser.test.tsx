import {
  activityContentFixtures,
  engineModeFixtures,
  programInputFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  checkActivity,
  expectCount,
  expectVerdict,
  focusOn,
  openActivity,
  openExplain,
  press,
} from "../_test-utils/activity-player";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { runProgram } from "../activities/_sandbox/run-program";
import { REGEX_TIME_LIMIT_MS } from "../activities/_sandbox/sandbox-host";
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

async function stepForward(times: number) {
  for (const _ of Array.from({ length: times })) {
    // oxlint-disable-next-line no-await-in-loop -- Each press runs one more step.
    await page.getByRole("button", { name: "Step forward" }).click();
  }
}

describe("computing activities", () => {
  it("grades the parsed HTML tree after editing a line", async () => {
    openActivity({ content: engineModeFixtures.codeRunner.html, template: "codeRunner" });
    await editableLine(2).fill("  <h1>Night Market</h1>");
    await page.getByRole("button", { name: "Run" }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("completes the lesson after checking the final Python activity", async () => {
    const lesson = buildLesson([activityStep({ content: activityContentFixtures.codeRunner })], {
      summary: { ideas: [{ text: "Python ranges stop before the end value." }], shape: "hub" },
    });

    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText("range stops before its end.")).toBeVisible();

    await editableLine(2).fill("for n in range(1, 101):");

    await expect
      .element(page.getByText("You changed the code. Run it again to see the new output."))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Check" })).toBeDisabled();

    await page.getByRole("button", { name: "Run" }).click();
    await expectCount(page.getByText("5050", { exact: true }), 2);
    await checkActivity();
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

  it("code runner: a run still going at Check never replaces the checked output", async () => {
    const slow = {
      ...javascriptRunner,
      fields: {
        ...javascriptRunner.fields,
        starterCode:
          'const until = Date.now() + 800;\nwhile (Date.now() < until) {}\nconsole.log("ran at " + Date.now());',
      },
    };

    openActivity({ content: slow, template: "codeRunner" });
    await page.getByRole("button", { name: "Run" }).click();
    const printed = page.getByText(/^ran at \d+$/u);

    await expect.element(printed).toBeVisible();

    const checked = printed.element().textContent;

    await editableLine(2).click();
    await userEvent.keyboard("{Enter}");
    await checkActivity();
    await expectVerdict("Not quite");

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 1500);
    });

    await expect.element(page.getByText(checked ?? "", { exact: true })).toBeVisible();

    await expectCount(page.getByText(/^ran at \d+$/u), 1);
  });

  it("code tracer: predicting the traced value is right", async () => {
    openActivity({ template: "codeTracer" });

    await expect.element(page.getByText("Step 1 of 4", { exact: true })).toBeVisible();

    await stepForward(2);

    await expect.element(page.getByText("What will mid be on pass 3?")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Step forward" })).toBeDisabled();

    await page.getByRole("button", { exact: true, name: "6" }).click();
    await stepForward(1);

    await expect.element(page.getByText("You said 6, and it was.")).toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("code tracer: marks each input line as the step that reads it runs", async () => {
    openActivity({ content: programInputFixtures.codeTracer, template: "codeTracer" });
    const rows = page.getByRole("list", { name: "Input" }).getByRole("listitem");

    await expect.element(page.getByText("Before the first line", { exact: true })).toBeVisible();
    await expect.element(rows.nth(0)).not.toHaveTextContent("Read");

    await stepForward(1);

    await expect.element(rows.nth(0)).toHaveTextContent("teaRead on this step");
    await expect.element(rows.nth(1)).not.toHaveTextContent("Read");

    await stepForward(1);

    await expect.element(rows.nth(0)).toHaveTextContent("teaRead");
    await expect.element(rows.nth(1)).toHaveTextContent("3Read on this step");

    await page.getByRole("button", { name: "Step back" }).click();

    await expect.element(rows.nth(0)).toHaveTextContent("teaRead on this step");
    await expect.element(rows.nth(1)).not.toHaveTextContent("Read");

    await page.getByRole("button", { name: "Step back" }).click();

    await expect.element(page.getByText("Before the first line", { exact: true })).toBeVisible();
    await expect.element(rows.nth(0)).not.toHaveTextContent("Read");
  });

  it("code runner: a run on the learner's own input answers nothing until the input is reset", async () => {
    openActivity({ content: programInputFixtures.codeRunner, template: "codeRunner" });
    const input = page.getByRole("textbox", { name: "Input" });

    await editableLine(3).fill('print(f"{quantity} x {product}")');
    await input.fill("milk\n2");
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText("2 x milk")).toBeVisible();

    await expect
      .element(
        page.getByText("This output is for your input. Reset the input to check your answer."),
      )
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Check" })).toBeDisabled();

    await page.getByRole("button", { name: "Reset input" }).click();

    await expect.element(input).toHaveValue("tea\n3");

    await expect
      .element(page.getByText("You changed the input. Run it again to see the new output."))
      .toBeVisible();

    await page.getByRole("button", { name: "Run" }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("code runner: blank lines after the activity's input still check the answer", async () => {
    openActivity({ content: programInputFixtures.codeRunner, template: "codeRunner" });
    const input = page.getByRole("textbox", { name: "Input" });

    await editableLine(3).fill('print(f"{quantity} x {product}")');
    await input.fill("tea\n3\n\n");

    await expect.element(input).toHaveValue("tea\n3\n\n");
    await expect.element(page.getByRole("button", { name: "Reset input" })).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Run" }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("SQL playground: the right query returns the expected rows", async () => {
    openActivity({ template: "sqlPlayground" });

    await page
      .getByRole("textbox", { name: "Query" })
      .fill(activityContentFixtures.sqlPlayground.fields.solution);

    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText("Your result: 3 rows")).toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
    const explain = await openExplain();

    await expect.element(explain.getByText("A query that works")).toBeVisible();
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
  ])("SQL playground: a result with $reason cannot be checked", async ({ message, query }) => {
    openActivity({ template: "sqlPlayground" });

    await page.getByRole("textbox", { name: "Query" }).fill(query);
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText(message)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Check" })).toBeDisabled();
  });

  it("pattern tester: a formula written the way the lesson writes it is right", async () => {
    openActivity({ content: engineModeFixtures.patternTester.algebra, template: "patternTester" });
    const formula = page.getByRole("textbox", { name: "Your formula" });

    await expect.element(formula).toHaveAttribute("placeholder", "2p + 1");
    await expect.element(page.getByText("Results show as you type.")).toBeVisible();

    await formula.fill("5(p + 2");

    await expect.element(page.getByText("Close the bracket to see your results.")).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Check" })).toBeDisabled();

    await formula.fill("5(x + 2)");

    await expect.element(page.getByText("There’s no x in this task. Use p.")).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Check" })).toBeDisabled();

    await formula.fill("5(p + 2)");

    await expect.element(page.getByText("3 of 3 examples pass.")).toBeVisible();

    await expectCount(page.getByLabelText("matches", { exact: true }), 3);
    await checkActivity();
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

    await expect
      .element(page.getByRole("region", { name: "Should match" }))
      .toMatchTextContent("2 of 2 pass");

    await focusOn(page.getByRole("button", { name: "Check" }));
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

    await expect.element(page.getByText("counted to 3", { exact: true })).toBeVisible();
  });

  it("pattern tester: a pattern that backtracks without end stops at the time limit, and the next run answers at once", async () => {
    openActivity({ content: runawayPatternTester, template: "patternTester" });
    const pattern = page.getByRole("textbox", { name: "Your pattern" });
    const shouldNotMatch = page.getByRole("region", { name: "Should not match" });
    const cantRun = page.getByText("Don’t repeat a repeating group");

    await pattern.fill(BACKTRACKS_WITHOUT_END);
    await pattern.fill("^a+b$");

    await expect.element(shouldNotMatch).toMatchTextContent("1 of 1 pass");

    await new Promise((resolve) => {
      setTimeout(resolve, REGEX_TIME_LIMIT_MS * 2);
    });

    await expect.element(shouldNotMatch).toMatchTextContent("1 of 1 pass");
    await expect.element(cantRun).not.toBeInTheDocument();

    await pattern.fill(BACKTRACKS_WITHOUT_END);

    await expect.element(cantRun, { timeout: REGEX_TIME_LIMIT_MS * 3 }).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Check" })).toBeDisabled();

    const started = performance.now();
    await pattern.fill("^a+b$");

    await expect.element(shouldNotMatch).toMatchTextContent("1 of 1 pass");

    const printed = await runProgram({ code: 'console.log("ok")', language: "javascript" });

    expect(printed.output).toBe("ok\n");
    expect(performance.now() - started).toBeLessThan(REGEX_TIME_LIMIT_MS);
  });
});
