import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { MAX_CODE_BYTES } from "@zoonk/core/library/activities/programs/program-languages";
import { type CodeRunResult } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { gluedIndent } from "@zoonk/learn/code/code-listing";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { checkActivity, expectVerdict } from "../_test-utils/activity-player";
import { render } from "../_test-utils/render";
import { buildAdapters, lessonPlayerElement } from "../_test-utils/render-lesson-player";
import { type CodeRunOutcome, type RunCode } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, contentStep } from "../preview/preview-steps";

const RUN_ID = "ec8eedd5-7adf-48aa-b686-ed38e40340b5";

const javaRunner: ActivityContentFor<"codeRunner"> = {
  ...activityContentFixtures.codeRunner,
  fields: {
    editableLines: [3],
    expectedOutput: "Hello, Java",
    language: "java",
    mistakes: [],
    solution:
      'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, Java");\n    }\n}',
    starterCode:
      'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello");\n    }\n}',
  },
  prompt: "Make it greet Java.",
  template: "codeRunner",
};

function printed(output: string, stopped: Partial<CodeRunResult> = {}): CodeRunOutcome {
  return {
    result: { error: null, errorOutput: "", output, runId: RUN_ID, stop: "done", ...stopped },
    status: "finished",
  };
}

const LEARN_ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: { buddy: "/buddy", journey: "/plan", signUp: "/login", today: "/", upgrade: "/plus" },
};

function openJava(
  runCode: RunCode,
  content: ActivityContentFor<"codeRunner"> = javaRunner,
  before: Parameters<typeof buildLesson>[0] = [],
) {
  const lesson = buildLesson([...before, activityStep({ content })]);
  const adapters = buildAdapters(lesson, { runCode: vi.fn(runCode) });

  render(
    <LearnProvider adapters={LEARN_ADAPTERS}>
      {lessonPlayerElement({ adapters, lesson })}
    </LearnProvider>,
    { reactStrictMode: true },
  );

  return adapters;
}

const lineThree = () => page.getByRole("textbox", { name: "Line 3, yours to edit" });
const runButton = () => page.getByRole("button", { exact: true, name: "Run" });
const STALE = "You changed the code. Run it again to see the new output.";

const LOOP = "        for (int n = 1; n <= 100; n++) total += n;";

const loopRunner = {
  ...javaRunner,
  fields: {
    ...javaRunner.fields,
    editableLines: [4],
    solution: `public class Main {\n    public static void main(String[] args) {\n        int total = 0;\n${LOOP}\n        System.out.println(total);\n    }\n}`,
    starterCode: `public class Main {\n    public static void main(String[] args) {\n        int total = 0;\n${LOOP.replace("<=", "<")}\n        System.out.println(total);\n    }\n}`,
  },
};

const longFirstWord = {
  ...javaRunner,
  fields: {
    ...javaRunner.fields,
    solution: javaRunner.fields.solution.replace(
      "    }",
      "        greetingsForEveryLanguageWeTeach.add(1);\n    }",
    ),
    starterCode: javaRunner.fields.starterCode.replace(
      "    }",
      "        greetingsForEveryLanguageWeTeach.add(1);\n    }",
    ),
  },
};

function rowsOf(element: Element): { start: number; text: string }[] {
  const rows = new Map<number, { start: number; text: string }>();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";

    for (let index = 0; index < text.length; index += 1) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const { left, top, width } = range.getBoundingClientRect();
      const row = rows.get(Math.round(top));
      const visible = (text[index] ?? "").trim() !== "" && width > 0;

      if (row) {
        row.text += text[index];
        row.start = visible ? Math.min(row.start, left) : row.start;
      } else {
        rows.set(Math.round(top), { start: visible ? left : Infinity, text: text[index] ?? "" });
      }
    }
  }

  return [...rows.values()];
}

function rangeWidth(element: Element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width;
}

function lineRows(number: number) {
  const line = document.querySelectorAll('[data-slot="code-line"]')[number - 1];
  const mirror = line?.querySelector('[data-slot="activity-code-line-input"] > span');
  const code = mirror ?? line?.children[1];

  if (!code) {
    throw new Error(`No line ${number}`);
  }

  return rowsOf(code);
}

async function expectWrappedLoop() {
  await expect.poll(() => lineRows(4).length).toBeGreaterThan(1);

  for (const number of [2, 3, 4, 5]) {
    const starts = lineRows(number).map((row) => row.start);

    expect(
      Math.max(...starts) - Math.min(...starts),
      `line ${number}'s row start spread`,
    ).toBeLessThan(1);
  }

  const words = lineRows(4).flatMap((row) => row.text.trim().split(/\s+/u));

  expect(words).toStrictEqual(LOOP.trim().split(/\s+/u));
  expect(lineRows(3)[0]?.start).toBeGreaterThan(lineRows(2)[0]?.start ?? Infinity);
}

const panel = () => document.querySelector('[data-slot="activity-canvas"]')?.clientHeight;

const lineFour = () => page.getByRole("textbox", { name: "Line 4, yours to edit" });

function returnColor() {
  return [...document.querySelectorAll('[data-slot="activity-code-line-input"] > span span')].find(
    (span) => span.textContent?.includes("return"),
  )?.className;
}

function column(): number {
  const line = document.querySelectorAll('[data-slot="code-line"]')[1];
  const probe = document.createElement("span");
  probe.textContent = "0".repeat(10);
  line?.children[1]?.append(probe);
  const width = probe.getBoundingClientRect().width / 10;
  probe.remove();
  return width;
}

describe("a code runner in a language our servers run", () => {
  it("uses Enter to run and modified Enter to check from the editor, then shows either program", async () => {
    const adapters = openJava(async () => printed("Hello?\n"), {
      ...javaRunner,
      fields: {
        ...javaRunner.fields,
        mistakes: [{ feedback: "Add Java to the greeting.", output: "Hello?" }],
      },
    });

    await lineThree().fill('        System.out.println("Hello?");');
    await userEvent.keyboard("{Enter}");

    await expect.element(page.getByText("Add Java to the greeting.")).toBeVisible();
    expect(page.getByText("Not quite", { exact: true }).query()).toBeNull();

    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await expectVerdict("Not quite");

    expect(adapters.runCode).toHaveBeenCalledOnce();
    expect(adapters.checkStep).toHaveBeenCalledOnce();

    await page.getByRole("button", { name: "Show working code" }).click();

    await expect.element(page.getByText('"Hello, Java"', { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Show your code" }).click();

    await expect.element(page.getByText('"Hello?"', { exact: true })).toBeVisible();
  });

  it("names the language's file, shows each phase once a run takes a moment, and checks the run it graded", async () => {
    const compiled = Promise.withResolvers<null>();
    const ran = Promise.withResolvers<null>();
    const finished = Promise.withResolvers<CodeRunOutcome>();

    const adapters = openJava(async ({ onPhase }) => {
      onPhase("starting");
      await compiled.promise;
      onPhase("compiling");
      await ran.promise;
      onPhase("running");
      return finished.promise;
    });

    await expect.element(page.getByText("Main.java", { exact: true })).toBeVisible();

    await lineThree().fill('        System.out.println("Hello, Java");');
    await runButton().click();

    await expect.element(page.getByText("Starting…", { exact: true })).toBeVisible();

    compiled.resolve(null);

    await expect.element(page.getByText("Compiling…", { exact: true })).toBeVisible();

    ran.resolve(null);

    await expect.element(page.getByText("Running…", { exact: true })).toBeVisible();

    finished.resolve(printed("Hello, Java\n"));

    await expect.element(page.getByText("Hello, Java", { exact: true }).first()).toBeVisible();
    await expect.element(page.getByText("Running…", { exact: true })).not.toBeInTheDocument();

    await checkActivity();
    await expectVerdict("Correct!");

    expect(adapters.checkStep).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: {
          answer: { kind: "output", output: "Hello, Java\n", runId: RUN_ID },
          kind: "activity",
        },
      }),
    );
  });

  it("keeps Run and the panel where they are through an edit, a run's phases and its result", async () => {
    await page.viewport(390, 844);
    const compiled = Promise.withResolvers<null>();
    const ran = Promise.withResolvers<null>();
    const finished = Promise.withResolvers<CodeRunOutcome>();

    openJava(async ({ onPhase }) => {
      onPhase("starting");
      await compiled.promise;
      onPhase("compiling");
      await ran.promise;
      onPhase("running");
      return finished.promise;
    });

    const run = () => runButton().element().getBoundingClientRect();
    const runAt = run();

    await lineThree().fill('        System.out.println("Hello, Java");');

    expect(run(), "the first edit leaves Run where it was").toStrictEqual(runAt);

    const height = panel();

    await runButton().click();

    await expect.element(page.getByText("Starting…", { exact: true })).toBeVisible();
    expect(panel()).toBe(height);

    compiled.resolve(null);

    await expect.element(page.getByText("Compiling…", { exact: true })).toBeVisible();
    expect(panel()).toBe(height);

    ran.resolve(null);

    await expect.element(page.getByText("Running…", { exact: true })).toBeVisible();
    expect(panel()).toBe(height);

    finished.resolve(printed("Hello, Java\n"));

    await expect.element(page.getByText("Running…", { exact: true })).not.toBeInTheDocument();
    expect(panel()).toBe(height);

    await lineThree().fill('        System.out.println("Hi, Java");');

    await expect.element(page.getByText(STALE)).toBeVisible();
    expect(run(), "an edit after a run leaves Run where it was").toStrictEqual(runAt);
  });

  it("hides the note that the code changed once Run answers it, and shows it again after a later edit", async () => {
    const finished = Promise.withResolvers<CodeRunOutcome>();
    const outcomes = [async () => printed("Hello\n"), async () => finished.promise];
    openJava(async () => (outcomes.shift() ?? (async () => printed("")))());

    await runButton().click();

    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();

    await lineThree().fill('        System.out.println("Hi");');

    await expect.element(page.getByText(STALE)).toBeVisible();

    await runButton().click();

    await expect.element(page.getByText(STALE)).not.toBeInTheDocument();

    finished.resolve(printed("Hi\n"));

    await expect.element(page.getByText("Hi", { exact: true }).first()).toBeVisible();
    await expect.element(page.getByText(STALE)).not.toBeInTheDocument();

    await lineThree().fill('        System.out.println("Hey");');

    await expect.element(page.getByText(STALE)).toBeVisible();
  });

  it("marks the line a build error names and names the error once, and says a run took too long without a time", async () => {
    const outcomes = [
      printed("", {
        error: { line: 3, message: "';' expected" },
        errorOutput:
          "Main.java:3: error: ';' expected\n        System.out.println(\"Hello\")\n1 error\n",
        stop: "error",
      }),
      printed("", { stop: "timeout" }),
    ];

    openJava(async () => outcomes.shift() ?? printed(""));
    await runButton().click();

    await expect.element(page.getByText("Line 3: ';' expected")).toBeVisible();
    expect(page.getByText("1 error").query()).toBeNull();

    await runButton().click();

    await expect
      .element(page.getByText("Stopped because it took too long. Is there a loop that never ends?"))
      .toBeVisible();
  });

  it("keeps what the program printed as it stopped when its error names no line", async () => {
    openJava(async () =>
      printed("", {
        error: { line: null, message: "The program ran out of memory." },
        errorOutput: 'Exception in thread "main" java.lang.OutOfMemoryError: Java heap space\n',
        stop: "error",
      }),
    );

    await runButton().click();

    await expect.element(page.getByText("The program ran out of memory.")).toBeVisible();

    await expect
      .element(page.getByText("java.lang.OutOfMemoryError: Java heap space"))
      .toBeVisible();
  });

  it("asks again under the same request after a run broke off, and under a new one once the code changed", async () => {
    const requests: string[] = [];
    const outcomes: CodeRunOutcome[] = [{ status: "offline" }, { status: "offline" }];

    openJava(async ({ requestId }) => {
      requests.push(requestId);
      return outcomes.shift() ?? printed("Hello\n");
    });

    await runButton().click();

    await expect.element(page.getByText("Running Java code needs a connection.")).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();

    await lineThree().fill('        System.out.println("Hi");');
    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();

    expect(requests).toHaveLength(3);
    expect(requests[1]).toBe(requests[0]);
    expect(requests[2]).not.toBe(requests[0]);
  });

  it("asks again under the same request after the server failed, and under a new one once it answered", async () => {
    const requests: string[] = [];
    const outcomes: CodeRunOutcome[] = [{ status: "serverError" }, { status: "unavailable" }];

    openJava(async ({ requestId }) => {
      requests.push(requestId);
      return outcomes.shift() ?? printed("Hello\n");
    });

    await runButton().click();

    await expect.element(page.getByText("We couldn't run your code.")).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.poll(() => requests).toHaveLength(2);

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();

    expect(requests[1]).toBe(requests[0]);
    expect(requests[2]).not.toBe(requests[1]);
  });

  it("counts a run for the code it ran when the learner changed it and changed it back meanwhile", async () => {
    const finished = Promise.withResolvers<CodeRunOutcome>();
    const adapters = openJava(async () => finished.promise);
    const right = '        System.out.println("Hello, Java");';

    await lineThree().fill(right);
    await runButton().click();
    await lineThree().fill('        System.out.println("Hello, Javá");');
    await lineThree().fill(right);
    finished.resolve(printed("Hello, Java\n"));

    await expect.element(page.getByText("Hello, Java", { exact: true }).first()).toBeVisible();
    await expect.element(page.getByText(STALE)).not.toBeInTheDocument();

    await checkActivity();
    await expectVerdict("Correct!");

    expect(adapters.checkStep).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: {
          answer: { kind: "output", output: "Hello, Java\n", runId: RUN_ID },
          kind: "activity",
        },
      }),
    );
  });

  it("shows a run as stale when its code differs from the editor's by one composed letter", async () => {
    const finished = Promise.withResolvers<CodeRunOutcome>();
    openJava(async () => finished.promise);

    await lineThree().fill('        System.out.println("Hello, Javá");');
    await runButton().click();
    await lineThree().fill('        System.out.println("Hello, Java\u0301");');
    finished.resolve(printed("Hello, Javá\n"));

    await expect.element(page.getByText(STALE)).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Check" })).toBeDisabled();
  });

  it("keeps the old output marked stale when the edited program can't run", async () => {
    const outcomes: CodeRunOutcome[] = [printed("Hello\n"), { status: "offline" }];
    openJava(async () => outcomes.shift() ?? printed(""));

    await runButton().click();

    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();

    await lineThree().fill('        System.out.println("Hi");');

    await expect.element(page.getByText(STALE)).toBeVisible();

    await runButton().click();

    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect.element(page.getByText(STALE)).toBeVisible();
  });

  it("says a program over the size limit is too long, without sending it or offering to try again", async () => {
    const runCode = vi.fn<RunCode>(async () => printed("Hello\n"));
    openJava(runCode);

    await lineThree().fill(`        // ${"é".repeat(MAX_CODE_BYTES / 2)}`);
    await runButton().click();

    await expect
      .element(page.getByText("This program is too long to run. Shorten it and try again."))
      .toBeVisible();

    expect(page.getByRole("button", { name: "Try again" }).query()).toBeNull();
    expect(runCode).not.toHaveBeenCalled();
    await expect.element(lineThree()).toBeEnabled();
  });

  it("says a program is too long when the server refuses it for its size", async () => {
    openJava(async () => ({ status: "tooLong" }));
    await runButton().click();

    await expect
      .element(page.getByText("This program is too long to run. Shorten it and try again."))
      .toBeVisible();

    expect(page.getByRole("button", { name: "Try again" }).query()).toBeNull();
  });

  it("stays busy while another run of the learner's is going, then shows its own", async () => {
    const outcomes: CodeRunOutcome[] = [{ status: "alreadyRunning" }];
    const requests: string[] = [];

    openJava(async ({ requestId }) => {
      requests.push(requestId);
      return outcomes.shift() ?? printed("Hello\n");
    });

    await runButton().click();

    await expect.element(runButton()).toHaveAttribute("aria-busy", "true");
    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();
    expect(requests).toStrictEqual([requests[0], requests[0]]);
  });

  it("says the code didn't run when the server couldn't run it", async () => {
    openJava(async () => ({ status: "unavailable" }));
    await runButton().click();

    await expect.element(page.getByText("We couldn't run your code.")).toBeVisible();
  });

  it("keeps Try again in its place, turned off, once the answer is checked", async () => {
    const outcomes: CodeRunOutcome[] = [printed("Hello, Java\n"), { status: "unavailable" }];
    const runCode = vi.fn<RunCode>(async () => outcomes.shift() ?? printed(""));
    openJava(runCode);

    await lineThree().fill('        System.out.println("Hello, Java");');
    await runButton().click();

    await expect.element(page.getByText("Hello, Java", { exact: true }).first()).toBeVisible();

    await runButton().click();

    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByRole("button", { name: "Try again" })).toBeDisabled();
    expect(runCode).toHaveBeenCalledTimes(2);
  });

  it("puts Subscribe in Run's place when the day's runs are used up", async () => {
    openJava(async () => ({ period: "day", status: "limitReached", tier: "free" }));
    await runButton().click();

    await expect.element(page.getByText("No more code runs today")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Subscribe" })).toBeVisible();
    expect(runButton().query()).toBeNull();
  });

  it("keeps the day's limit and Output in place once a run it refused is checked right", async () => {
    const outcomes: CodeRunOutcome[] = [
      printed("Hello, Java\n"),
      { period: "day", status: "limitReached", tier: "free" },
    ];

    openJava(async () => outcomes.shift() ?? printed(""));

    await lineThree().fill('        System.out.println("Hello, Java");');
    await runButton().click();

    await expect.element(page.getByText("Hello, Java", { exact: true }).first()).toBeVisible();

    await runButton().click();

    await expect.element(page.getByText("No more code runs today")).toBeVisible();

    const output = page.getByText("Output", { exact: true });
    const before = output.element().getBoundingClientRect().top;

    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("No more code runs today")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Subscribe" })).toBeVisible();
    expect(output.element().getBoundingClientRect().top).toBe(before);
  });

  it("brings back the bar for the working code in the limit's room once a refused run is checked wrong", async () => {
    const outcomes: CodeRunOutcome[] = [
      printed("Hello\n"),
      { period: "day", status: "limitReached", tier: "free" },
    ];

    openJava(async () => outcomes.shift() ?? printed(""));

    await runButton().click();

    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();

    await runButton().click();

    await expect.element(page.getByText("No more code runs today")).toBeVisible();

    const output = page.getByText("Output", { exact: true });
    const before = output.element().getBoundingClientRect().top;

    await checkActivity();
    await expectVerdict("Not quite");

    await expect.element(page.getByRole("button", { name: "Show working code" })).toBeVisible();
    expect(page.getByRole("link", { name: "Subscribe" }).query()).toBeNull();
    expect(output.element().getBoundingClientRect().top).toBe(before);
  });

  it("offers no plan for the day's run ceiling, which every plan shares, and turns Run off", async () => {
    const runCode = vi.fn<RunCode>(async () => ({
      ceiling: true,
      period: "day",
      status: "limitReached",
      tier: "free",
    }));

    openJava(runCode);
    await runButton().click();

    await expect.element(page.getByText("No more code runs today")).toBeVisible();
    await expect.element(page.getByText("More tomorrow.")).toBeVisible();
    expect(page.getByRole("link", { name: "Subscribe" }).query()).toBeNull();
    await expect.element(runButton()).toBeDisabled();

    await lineThree().fill('        System.out.println("Hi");');
    await userEvent.keyboard("{Enter}");

    expect(runCode).toHaveBeenCalledOnce();
  });

  it("puts making an account in Run's place when running needs one", async () => {
    openJava(async () => ({ status: "signUpRequired" }));
    await runButton().click();

    await expect.element(page.getByText("This needs a free account")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Create a free account" })).toBeVisible();
    expect(runButton().query()).toBeNull();
  });

  it("turns Run off for a short break and brings it back when the break ends", async () => {
    const outcomes: CodeRunOutcome[] = [{ retryAfterSeconds: 1, status: "slowDown" }];
    openJava(async () => outcomes.shift() ?? printed("Hello\n"));

    await runButton().click();

    await expect.element(page.getByText("Take a short break.").first()).toBeVisible();
    await expect.element(runButton()).toBeDisabled();
    await expect.element(runButton()).toBeEnabled();

    await runButton().click();

    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();
  });

  it("colors the line to edit as the program reads it, inside a comment opened above it", async () => {
    const commented = {
      ...javaRunner,
      fields: {
        ...javaRunner.fields,
        starterCode:
          'public class Main {\n    /* The old way:\n    return total;\n    */\n    public static void main(String[] args) {\n        System.out.println("Hello");\n    }\n}',
      },
    };

    openJava(async () => printed("Hello\n"), commented);

    await expect.element(lineThree()).toHaveValue(gluedIndent("    return total;"));
    expect(returnColor()).toContain("italic");

    await lineThree().fill("    return total; } */");

    await expect.poll(returnColor).toContain("italic");
  });

  describe("on a phone, where lines wrap", () => {
    it("keeps the learner's line on the rows it had as a field once the answer is checked", async () => {
      await page.viewport(393, 852);
      document.documentElement.style.fontSize = "200%";

      onTestFinished(() => {
        document.documentElement.style.removeProperty("font-size");
      });

      openJava(async () => printed("Hello, Java\n"));

      await lineThree().fill('        System.out.println("Hello, Java");');
      await runButton().click();

      await expect.element(page.getByText("Hello, Java", { exact: true }).first()).toBeVisible();

      const rows = lineRows(3).map((row) => row.text);

      expect(rows.length).toBeGreaterThan(1);

      await checkActivity();
      await expectVerdict("Correct!");

      expect(lineRows(3).map((row) => row.text)).toStrictEqual(rows);
    });

    it("shows the complete printed and expected output without sideways scrolling", async () => {
      await page.viewport(393, 852);
      const output = "Check complete\n  Keep  the spaces";

      openJava(async () => printed(output), {
        ...javaRunner,
        fields: { ...javaRunner.fields, expectedOutput: output },
      });

      await runButton().click();

      const values = page.getByText("Check complete Keep the spaces", { exact: true });

      await expect.element(values.first()).toBeVisible();

      const printedValue = values.first().element();
      const expectedValue = values.last().element();
      const printedBox = printedValue.getBoundingClientRect();
      const expectedBox = expectedValue.getBoundingClientRect();

      expect(printedValue.textContent).toBe(output);
      expect(expectedValue.textContent).toBe(output);
      expect(expectedBox.top).toBeGreaterThan(printedBox.bottom);
      expect(rangeWidth(printedValue)).toBeLessThanOrEqual(printedBox.width);
      expect(rangeWidth(expectedValue)).toBeLessThanOrEqual(expectedBox.width);
      expect(printedValue.scrollWidth).toBeLessThanOrEqual(printedValue.clientWidth);
      expect(expectedValue.scrollWidth).toBeLessThanOrEqual(expectedValue.clientWidth);
      expect(printedBox.right).toBeLessThanOrEqual(document.documentElement.clientWidth);
      expect(expectedBox.right).toBeLessThanOrEqual(document.documentElement.clientWidth);
    });

    it("keeps the recap below the runner and preserves the example's printed lines", async () => {
      await page.viewport(393, 852);
      const result = "Check complete\n  Keep  the spaces";

      const worked = contentStep("workedExample", {
        content: {
          ...playableStepContent.workedExample,
          result: `\`\`\`text\n${result}\n\`\`\``,
          steps: [
            { text: '```java\nSystem.out.println("Check complete");\n```' },
            { text: "Read what the program printed." },
          ],
        },
      });

      openJava(async () => printed("Hello?\n"), javaRunner, [worked]);
      await page.getByRole("button", { name: "Next step" }).click();
      await page.getByRole("button", { name: "Continue" }).click();

      const recap = page.getByRole("button", { name: /^From the lesson/u });

      await expect.element(recap).toBeVisible();

      await runButton().click();

      const printedValue = page.getByText("Hello?", { exact: true });

      await expect.element(printedValue).toBeVisible();

      expect(recap.element().getBoundingClientRect().top).toBeGreaterThan(
        printedValue.element().getBoundingClientRect().bottom,
      );

      await recap.click();

      await expect.element(recap).toHaveAttribute("aria-expanded", "true");

      const recapPanel = document.querySelector('[data-slot="lesson-recap-row"]');
      const output = recapPanel?.querySelector("pre");

      expect(output?.checkVisibility()).toBe(true);
      expect(output?.textContent).toBe(result);

      expect(recapPanel?.querySelector('[data-slot="code-line"]')?.textContent).toContain(
        'System.out.println("Check complete");',
      );
    });

    it("holds Run in place and clears the result when starting over", async () => {
      await page.viewport(393, 852);
      openJava(async () => printed("Hellp, Java\n"));

      const code = '        System.out.println("Hellp, Java");';
      await lineThree().fill(code);

      const runPosition = () => {
        const { x, y } = runButton().element().getBoundingClientRect();
        return { x, y };
      };

      const position = runPosition();
      await runButton().click();

      await expect.poll(() => document.querySelector("pre mark")?.textContent).toBe("p");

      expect(runPosition()).toStrictEqual(position);

      await lineThree().fill('        System.out.println("Hello, Java");');

      await expect.element(page.getByText(STALE)).toBeVisible();
      expect(runPosition()).toStrictEqual(position);

      await page.getByRole("button", { name: "Start over" }).click();

      await expect
        .element(lineThree())
        .toHaveValue(gluedIndent('        System.out.println("Hello");'));

      await expect.element(page.getByText("Run the code to see it")).toBeVisible();
      expect(page.getByText("Hellp, Java", { exact: true }).query()).toBeNull();
      expect(page.getByText(STALE).query()).toBeNull();
      await expect.element(page.getByRole("button", { exact: true, name: "Check" })).toBeDisabled();
    });

    it("breaks the line to edit between words and starts its rows under its code", async () => {
      await page.viewport(390, 844);
      openJava(async () => printed("5050\n"), loopRunner);
      await lineFour().fill(LOOP);

      await expectWrappedLoop();

      expect(lineRows(3)[0]?.start).toBeCloseTo((lineRows(2)[0]?.start ?? 0) + 4 * column(), 0);
    });

    it("keeps a wrapped line's indentation and first word together on its first row", async () => {
      await page.viewport(390, 844);
      openJava(async () => printed("Hello\n"), longFirstWord);
      await lineThree().fill('        System.out.println("Hello, Java");');

      await expect.poll(() => lineRows(3).length).toBeGreaterThan(1);
      expect(lineRows(3)[0]?.text.trim(), "the line to edit").not.toBe("");
      expect(lineRows(4).length).toBeGreaterThan(1);
      expect(lineRows(4)[0]?.text.trim(), "a line to read").not.toBe("");
    });

    it("shows each phase of a run whole, on one row and in the output's room, at 200% text", async () => {
      await page.viewport(390, 844);
      document.documentElement.style.fontSize = "200%";
      const compiled = Promise.withResolvers<null>();
      const finished = Promise.withResolvers<CodeRunOutcome>();

      try {
        openJava(async ({ onPhase }) => {
          onPhase("starting");
          await compiled.promise;
          onPhase("compiling");
          return finished.promise;
        });

        await lineThree().fill('        System.out.println("Hello, Java");');
        const height = panel();
        await runButton().click();

        for (const phase of ["Starting…", "Compiling…"]) {
          if (phase === "Compiling…") {
            compiled.resolve(null);
          }

          const line = page.getByText(phase, { exact: true });

          // oxlint-disable-next-line no-await-in-loop -- Each phase shows in turn.
          await expect.element(line).toBeVisible();

          const shown = line.element();
          const text = document.createRange();
          text.selectNodeContents(shown);
          const cell = shown.parentElement?.getBoundingClientRect();

          expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(cell?.right ?? 0);
          expect(text.getClientRects()).toHaveLength(1);
          expect(panel()).toBe(height);
        }

        finished.resolve(printed("Hello, Java\n"));

        await expect.element(page.getByText("Compiling…", { exact: true })).not.toBeInTheDocument();
      } finally {
        document.documentElement.style.fontSize = "";
      }
    });

    it("keeps a character from beyond the basic plane whole after a line's indentation", async () => {
      const mathLine = {
        ...javaRunner,
        fields: {
          ...javaRunner.fields,
          solution: javaRunner.fields.solution.replace("    }", "        𝑥̂ = 1;\n    }"),
          starterCode: javaRunner.fields.starterCode.replace("    }", "        𝑥̂ = 1;\n    }"),
        },
      };

      openJava(async () => printed("Hello\n"), mathLine);

      await expect.element(page.getByText("Main.java")).toBeVisible();

      const line = document.querySelectorAll('[data-slot="code-line"]')[3];
      const runs = [...(line?.querySelectorAll("span") ?? [])].map((run) => run.textContent ?? "");

      expect(line?.textContent).toContain("𝑥̂ = 1;");
      expect(runs.every((run) => run.isWellFormed())).toBe(true);
      expect(runs.some((run) => run.endsWith("𝑥̂"))).toBe(true);
    });

    it("keeps each level's depth and whole words at 200% text", async () => {
      await page.viewport(390, 844);
      document.documentElement.style.fontSize = "200%";

      try {
        openJava(async () => printed("5050\n"), loopRunner);
        await lineFour().fill(LOOP);
        await expectWrappedLoop();
      } finally {
        document.documentElement.style.fontSize = "";
      }
    });
  });
});
