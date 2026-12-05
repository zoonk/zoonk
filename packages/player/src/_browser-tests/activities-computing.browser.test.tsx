import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, onTestFinished } from "vitest";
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
import { atViewport } from "../_test-utils/browser-viewport";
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

  it("code runner: JavaScript output that differs is wrong", async () => {
    openActivity({ content: javascriptRunner, template: "codeRunner" });
    await page.getByRole("button", { name: "Run" }).click();

    await expect.element(page.getByText("map returns a new array.")).toBeVisible();

    await checkActivity();
    await expectVerdict("Not quite");
  });

  it("code runner: guides the learner when Python's syntax diagnostic suggests a comma", async () => {
    openActivity({
      content: {
        ...activityContentFixtures.codeRunner,
        fields: {
          editableLines: [1],
          expectedOutput: "Good morning!",
          language: "python",
          mistakes: [],
          solution: 'print("Good morning!")',
          starterCode: "print(Good morning!)",
        },
      },
      template: "codeRunner",
    });

    await page.getByRole("button", { name: "Run" }).click();

    await expect
      .element(page.getByText(/Check the punctuation and matching quotes/u))
      .toBeVisible();

    await expect.element(page.getByText(/SyntaxError: invalid syntax/u)).toBeVisible();
  });

  it("code runner: long output wraps within the phone's output box", async () => {
    const wide = {
      ...javascriptRunner,
      fields: {
        ...javascriptRunner.fields,
        starterCode: `const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n);\nconsole.log("${"wide ".repeat(30)}");`,
      },
    };

    await atViewport({ height: 800, width: 320 }, async () => {
      openActivity({ content: wide, template: "codeRunner" });
      await page.getByRole("button", { name: "Run" }).click();
      const result = page.getByText(/^wide(?: wide)+\s*$/u);

      await expect.element(result).toBeVisible();

      const text = result.element();
      const range = document.createRange();
      range.selectNodeContents(text);

      expect(range.getClientRects().length).toBeGreaterThan(1);
      expect(text.scrollWidth).toBe(text.clientWidth);
    });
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

  it("code tracer: a wrong prediction shows the traced value", async () => {
    openActivity({ template: "codeTracer" });
    await stepForward(2);
    await page.getByRole("button", { exact: true, name: "5" }).click();
    await checkActivity();
    await expectVerdict("Not quite");
    const explain = await openExplain();

    await expect.element(explain.getByText("You said 5; it was 6.")).toBeVisible();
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

  it("SQL playground: OR instead of AND shows the expected rows", async () => {
    openActivity({ template: "sqlPlayground" });

    const query =
      "SELECT name, pop_millions FROM countries WHERE continent = 'Asia' OR pop_millions > 200 ORDER BY pop_millions DESC;";

    const editor = page.getByRole("textbox", { name: "Query" });
    await editor.fill(query);

    const run = page.getByRole("button", { exact: true, name: "Run" });
    const chip = page.getByRole("button", { exact: true, name: "WHERE" });
    const result = page.getByText("Your result: 4 rows");
    const card = page.getByRole("figure");

    const resultTop = () =>
      result.element().getBoundingClientRect().top - card.element().getBoundingClientRect().top;

    await run.click();

    await expect.element(result).toBeVisible();
    await expect.element(chip).toBeEnabled();

    const top = resultTop();

    await checkActivity();
    await expectVerdict("Not quite");

    expect(resultTop()).toBe(top);
    await expect.element(run).toBeDisabled();
    await expect.element(chip).toBeDisabled();
    await expect.element(editor).toHaveValue(query);

    const explain = await openExplain();

    await expect.element(explain.getByText("Expected result, in this order")).toBeVisible();
    await expect.element(explain.getByText("OR keeps rows that pass either test.")).toBeVisible();
  });

  it("SQL playground: a join without its condition returns too many rows to check", async () => {
    openActivity({ template: "sqlPlayground" });

    await page
      .getByRole("textbox", { name: "Query" })
      .fill("SELECT a.name FROM countries a, countries b, countries c, countries d;");

    await page.getByRole("button", { name: "Run" }).click();

    await expect
      .element(page.getByText("The query returned too many rows. Is a join missing its condition?"))
      .toBeVisible();

    await expect.element(page.getByRole("button", { name: "Check" })).toBeDisabled();
  });

  it("pattern tester: examples pass as the pattern grows", async () => {
    openActivity({ template: "patternTester" });
    const pattern = page.getByRole("textbox", { name: "Your pattern" });
    const examples = page.getByRole("region", { name: "Should not match" });

    await expect.element(examples.getByRole("listitem").first()).toBeVisible();

    const sampleLeft = () => {
      const first = examples.getByRole("listitem").first().element();
      const text = document.createRange();
      text.selectNodeContents(first.firstChild!);
      return text.getBoundingClientRect().left;
    };

    const left = sampleLeft();
    await pattern.fill(String.raw`^\d{5}`);

    await expect
      .element(page.getByRole("region", { name: "Should not match" }))
      .toMatchTextContent("1 of 3 pass");

    await pattern.fill(String.raw`^\d{5}(-\d{4})?$`);

    await expect
      .element(page.getByRole("region", { name: "Should not match" }))
      .toMatchTextContent("3 of 3 pass");

    const card = page.getByRole("figure");

    const boardTop = () =>
      examples.element().getBoundingClientRect().top - card.element().getBoundingClientRect().top;

    const top = boardTop();

    await checkActivity();
    await expectVerdict("Correct!");

    expect(boardTop()).toBe(top);
    expect(sampleLeft()).toBe(left);
  });

  it("pattern tester: numbers in a regex task are text to match, so they aren't grouped", async () => {
    const { patternTester } = activityContentFixtures;

    openActivity({
      content: {
        ...patternTester,
        fields: {
          ...patternTester.fields,
          hints: [{ hint: "941031 has six digits.", mistake: "Matches extra digits" }],
        },
      },
      template: "patternTester",
    });

    await expect
      .element(page.getByText("Match US ZIP codes, like 94103 or 94103-1234."))
      .toBeVisible();

    await page.getByRole("button", { name: "Show a hint" }).click();

    await expect.element(page.getByText("941031 has six digits.")).toBeVisible();
  });

  it("pattern tester: a formula is checked cell by cell", async () => {
    openActivity({
      content: engineModeFixtures.patternTester.spreadsheet,
      template: "patternTester",
    });

    await page.getByRole("button", { name: "Show a hint" }).click();

    await expect.element(page.getByText("Add the increase to the price.")).toBeVisible();

    await page.getByRole("textbox", { name: "Your formula" }).fill("=A1*B1");
    await checkActivity();
    await expectVerdict("Not quite");
    const explain = await openExplain();

    await expect.element(explain.getByText("Add the increase to the price.")).toBeVisible();
    await expect.element(explain.getByText("A formula that works")).toBeVisible();
    await expect.element(explain.getByText("=A1*(1+B1)")).toBeVisible();
  });

  it("pattern tester: a formula written the way the lesson writes it is right", async () => {
    openActivity({ content: engineModeFixtures.patternTester.algebra, template: "patternTester" });
    const formula = page.getByRole("textbox", { name: "Your formula" });

    await expect.element(formula).toHaveAttribute("placeholder", "2p + 1");
    await expect.element(page.getByText("Results show as you type.")).toBeVisible();

    await formula.fill("5(p + 2");

    await expect.element(page.getByText("Close the bracket to see your results.")).toBeVisible();

    await formula.fill("5(x + 2)");

    await expect.element(page.getByText("There's no x in this task. Use p.")).toBeVisible();

    await formula.fill("5(p + 2)");

    await expect.element(page.getByText("3 of 3 examples pass.")).toBeVisible();

    await expectCount(page.getByLabelText("matches", { exact: true }), 3);
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("pattern tester: a spreadsheet formula needs * as a spreadsheet does", async () => {
    openActivity({
      content: engineModeFixtures.patternTester.spreadsheet,
      template: "patternTester",
    });

    const formula = page.getByRole("textbox", { name: "Your formula" });
    await formula.fill("=A1(1+B1)");

    await expect.element(page.getByText("Can't read what comes after “=A1”.")).toBeVisible();

    await formula.fill("=a1*(1+b1)");

    await expect.element(page.getByText("2 of 2 examples pass.")).toBeVisible();
  });

  it("pattern tester: the status line never moves the examples, even in large text", async () => {
    document.documentElement.style.fontSize = "200%";

    onTestFinished(() => {
      document.documentElement.style.removeProperty("font-size");
    });

    await atViewport({ height: 812, width: 375 }, async () => {
      openActivity({
        content: engineModeFixtures.patternTester.algebra,
        template: "patternTester",
      });

      const formula = page.getByRole("textbox", { name: "Your formula" });

      await expect.element(page.getByRole("table")).toBeVisible();

      const table = page.getByRole("table").element();
      const tops: number[] = [];

      const states = [
        ["", "Results show as you type."],
        ["5(p + 2", "Close the bracket to see your results."],
        ["5(x + 2)", "There's no x in this task. Use p."],
        ["5 3", "Can't read what comes after “5”."],
        ["5p +", "Finish the formula to see your results."],
        ["5(p + 2)", "3 of 3 examples pass."],
      ] as const;

      for (const [typed, status] of states) {
        // oxlint-disable-next-line no-await-in-loop -- Each state is typed, shown and measured in turn.
        await formula.fill(typed);

        // oxlint-disable-next-line no-await-in-loop -- The line has to show the state before it's measured.
        await expect.element(page.getByText(status)).toBeVisible();

        tops.push(table.getBoundingClientRect().top);
      }

      expect(new Set(tops).size).toBe(1);
    });
  });

  it("pattern tester: a regex that can't run says so in its list, and nothing moves", async () => {
    openActivity({ template: "patternTester" });

    const pattern = page.getByRole("textbox", { name: "Your pattern" });
    const shouldMatch = page.getByRole("region", { name: "Should match" });

    const firstTop = () =>
      shouldMatch.getByRole("listitem").first().element().getBoundingClientRect().top;

    await expect.element(shouldMatch.getByRole("listitem").first()).toBeVisible();

    const empty = firstTop();

    await pattern.fill(String.raw`(\d`);

    await expect.element(shouldMatch.getByText("Finish the pattern")).toBeVisible();
    expect(firstTop()).toBe(empty);

    await pattern.fill(String.raw`^\d{5}$`);

    await expect.element(shouldMatch).toMatchTextContent("1 of 2 pass");
    expect(firstTop()).toBe(empty);

    await expect.element(page.getByText("Results show as you type.")).not.toBeInTheDocument();
    await expect.element(page.getByText("4 of 5 examples pass.")).toBeInTheDocument();

    await pattern.fill(String.raw`^\d{5}(-\d{4})?$`);

    await expect.element(page.getByText("5 of 5 examples pass.")).toBeInTheDocument();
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
    const cantRun = page.getByText("Don't repeat a repeating group");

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

    const started = performance.now();
    await pattern.fill("^a+b$");

    await expect.element(shouldNotMatch).toMatchTextContent("1 of 1 pass");

    const printed = await runProgram({ code: 'console.log("ok")', language: "javascript" });

    expect(printed.output).toBe("ok\n");
    expect(performance.now() - started).toBeLessThan(REGEX_TIME_LIMIT_MS);
  });
});
