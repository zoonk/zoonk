import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { MAX_CODE_BYTES } from "@zoonk/core/library/activities/programs/program-languages";
import { type CodeRunResult } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { gluedIndent } from "@zoonk/learn/code/code-listing";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { checkActivity, expectVerdict } from "../_test-utils/activity-player";
import { render } from "../_test-utils/render";
import { buildAdapters, lessonPlayerElement } from "../_test-utils/render-lesson-player";
import { type CodeRunOutcome, type RunCode } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep } from "../preview/preview-steps";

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
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    speaking: "/speaking",
    today: "/",
    upgrade: "/plus",
  },
};

function openJava(runCode: RunCode, content: ActivityContentFor<"codeRunner"> = javaRunner) {
  const lesson = buildLesson([activityStep({ content })]);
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

/** The text of each row a code line wraps onto, as drawn. */
function lineRows(number: number): string[] {
  const line = document.querySelectorAll('[data-slot="code-line"]')[number - 1];
  const mirror = line?.querySelector('[data-slot="activity-code-line-input"] > span');
  const code = mirror ?? line?.children[1];

  if (!code) {
    throw new Error(`No line ${number}`);
  }

  const rows = new Map<number, string>();
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";

    for (let index = 0; index < text.length; index += 1) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const top = Math.round(range.getBoundingClientRect().top);
      rows.set(top, (rows.get(top) ?? "") + text[index]);
    }
  }

  return [...rows.values()];
}

const STALE = "You changed the code. Run it again to see the new output.";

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

  it("sends the input lines, and asks under a new request once the input changed", async () => {
    const sent: { input: readonly string[]; requestId: string }[] = [];
    const outcomes: CodeRunOutcome[] = [{ status: "offline" }];

    openJava(
      async ({ input, requestId }) => {
        sent.push({ input, requestId });
        return outcomes.shift() ?? printed("Hello\n");
      },
      { ...javaRunner, fields: { ...javaRunner.fields, input: ["Ana"] } },
    );

    await runButton().click();

    await expect.element(page.getByText("Running Java code needs a connection.")).toBeVisible();

    await page.getByRole("textbox", { name: "Input" }).fill("Bo");
    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByText("Hello", { exact: true }).first()).toBeVisible();

    expect(sent.map((request) => request.input)).toStrictEqual([["Ana"], ["Bo"]]);
    expect(sent[1]?.requestId).not.toBe(sent[0]?.requestId);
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

      const rows = lineRows(3);

      expect(rows.length).toBeGreaterThan(1);

      await checkActivity();
      await expectVerdict("Correct!");

      expect(lineRows(3)).toStrictEqual(rows);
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
  });
});
