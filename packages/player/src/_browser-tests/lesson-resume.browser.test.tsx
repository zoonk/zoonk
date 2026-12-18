import { MAX_ANSWER_DURATION_MS } from "@zoonk/core/learner/contract";
import { lessonStepCheckInputSchema } from "@zoonk/core/lesson-player/contract";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, languageStep, teachingStep } from "../preview/preview-steps";

const QUESTION = 'What does the electron "cloud" show?';
const RIGHT_OPTION = "Where the electron is most likely to be found";
const TEN_HOURS_MS = 36_000_000;

function createLesson() {
  return buildLesson([
    teachingStep("explanation"),
    teachingStep("check"),
    {
      ...teachingStep("explanation"),
      content: { text: "Denser means more likely.", title: "Reading it" },
    },
    teachingStep("check"),
  ]);
}

function checkIds(lesson: ReturnType<typeof createLesson>) {
  return lesson.steps.filter((step) => step.kind === "check").map((step) => step.id);
}

async function answerRight() {
  await page.getByRole("radio", { name: RIGHT_OPTION }).click();
  await page.getByRole("button", { name: /^Check/u }).click();

  await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
}

async function reopenSql(query?: string) {
  const sql = activityStep({ content: activityContentFixtures.sqlPlayground });
  const lesson = buildLesson([sql, teachingStep("explanation"), teachingStep("check")]);

  const resume = [
    runAnswer({
      answer: {
        answer: { columns: ["answer"], kind: "rows", query, rows: [[7]] },
        kind: "activity",
      },
      stepId: sql.id,
    }),
  ];

  const adapters = buildAdapters(lesson, {
    startLesson: () => Promise.resolve(startedRun({ answers: resume })),
  });

  renderLessonPlayer({ adapters, lesson, resume });

  await page.getByRole("button", { name: "Previous screen" }).click();

  await expect.element(page.getByText("Your result: 1 row")).toBeVisible();

  expect(adapters.checkStep).not.toHaveBeenCalled();

  return page.getByRole("textbox", { name: "Query" });
}

describe("coming back to a lesson", () => {
  it.each([true, false])(
    "marks a restored choice by its saved verdict after a key change (%s)",
    async (isCorrect) => {
      const lesson = createLesson();
      const [stepId = ""] = checkIds(lesson);
      const optionId = isCorrect ? "path" : "likely";
      const resume = [runAnswer({ answer: { kind: "check", optionId }, isCorrect, stepId })];

      renderLessonPlayer({
        adapters: buildAdapters(lesson, {
          startLesson: async () => startedRun({ answers: resume }),
        }),
        lesson,
        resume,
      });

      await expect.element(page.getByRole("heading", { name: "Reading it" })).toBeVisible();

      await page.getByRole("button", { name: "Previous screen" }).click();

      const picked = page.getByRole("radio", {
        name: isCorrect ? "The electron's exact path" : RIGHT_OPTION,
      });

      await expect.element(picked).toBeChecked();
      await expect.element(picked).toHaveAttribute("data-result", isCorrect ? "right" : "wrong");

      await expect
        .element(page.getByRole("radio", { name: RIGHT_OPTION }))
        .not.toHaveAttribute("data-result", "right");
    },
  );

  it("keeps the summary after the last check with the checked answer one screen back", async () => {
    const check = teachingStep("check");
    const lesson = buildLesson([check, teachingStep("summary")]);
    const resume = [runAnswer({ answer: { kind: "check", optionId: "likely" }, stepId: check.id })];

    const adapters = buildAdapters(lesson, {
      startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    });

    renderLessonPlayer({ adapters, lesson, resume });

    await expect.element(page.getByText(/An electron doesn't follow a path/u)).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(page.getByRole("radio", { name: RIGHT_OPTION })).toBeChecked();
    expect(adapters.completeLesson).not.toHaveBeenCalled();
  });

  it("only preselects an answer supplied when the player opens, checking it on a learner tap", async () => {
    const first = teachingStep("check");
    const lesson = buildLesson([first]);
    const adapters = buildAdapters(lesson);
    const option = first.content.options[0];

    if (!option) {
      throw new Error("The first question needs an option");
    }

    renderLessonPlayer({ adapters, firstAnswer: option.id, lesson });

    await expect.element(page.getByRole("radio", { name: option.text })).toBeChecked();
    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeEnabled();
    expect(adapters.checkStep).not.toHaveBeenCalled();
    expect(adapters.completeLesson).not.toHaveBeenCalled();

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
    expect(adapters.checkStep).toHaveBeenCalledOnce();
  });

  it("resumes past a saved check when the original catalog answer is still in the link", async () => {
    const first = teachingStep("check");

    const lesson = buildLesson([
      first,
      {
        ...teachingStep("explanation"),
        content: { text: "Denser means more likely.", title: "Reading it" },
      },
      teachingStep("check"),
    ]);

    const adapters = buildAdapters(lesson);
    const option = first.content.options[0];

    if (!option) {
      throw new Error("The first question needs an option");
    }

    renderLessonPlayer({
      adapters,
      firstAnswer: option.id,
      lesson,
      resume: [runAnswer({ stepId: first.id })],
    });

    await expect.element(page.getByText("Denser means more likely.")).toBeVisible();
    expect(adapters.startLesson).not.toHaveBeenCalled();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("reopens past a question the learner moved on from unchecked, without asking it again", async () => {
    const lesson = createLesson();
    const [excused] = checkIds(lesson);
    const reading = lesson.steps[2];

    if (!excused || !reading) {
      throw new Error("The lesson needs a question and the reading after it");
    }

    const place = {
      atMap: false,
      challenges: [],
      examples: [],
      guesses: [],
      missing: [],
      samples: [],
      stepId: reading.id,
    };

    renderLessonPlayer({ lesson, optionalStepIds: [excused], place, resume: [] });

    await expect.element(page.getByText("Denser means more likely.")).toBeVisible();
    await expect.element(page.getByRole("radio", { name: RIGHT_OPTION })).not.toBeInTheDocument();
  });

  it("reveals a guest's guess when the only saved answer is for a removed step", async () => {
    const lesson = buildLesson([teachingStep("hook"), teachingStep("check")]);
    const adapters = buildAdapters(lesson);

    renderLessonPlayer({
      adapters,
      firstAnswer: "yes",
      lesson,
      resume: [runAnswer({ stepId: "removed" })],
      viewer: { learnerId: null },
    });

    await expect.element(page.getByText(/The electron doesn't follow a path/u)).toBeVisible();
    expect(adapters.startLesson).not.toHaveBeenCalled();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it.each([
    {
      activate: () => page.getByRole("main", { name: "Lesson content" }).click(),
      input: "a press",
    },
    {
      activate: () => document.querySelector<HTMLElement>(`#${LESSON_CONTENT_ID}`)?.click(),
      input: "a click with no press before it, as assistive tools send",
    },
  ])(
    "leaves a learner where they are when $input in the lesson comes before a slow start",
    async ({ activate }) => {
      const lesson = createLesson();
      const [first] = checkIds(lesson);

      const start =
        Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["startLesson"]>>>();

      const startLesson = vi.fn<LessonPlayerAdapters["startLesson"]>(() => start.promise);
      const adapters = buildAdapters(lesson, { startLesson });

      renderLessonPlayer({ adapters, lesson, resume: [] });

      await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();

      const main = page.getByRole("main", { name: "Lesson content" }).element();
      main.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "F5" }));
      main.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ctrlKey: true, key: "r" }));

      expect(startLesson).not.toHaveBeenCalled();

      await activate();

      start.resolve(
        startedRun({
          answers: [
            runAnswer({
              answer: { kind: "check", optionId: "likely" },
              answerText: RIGHT_OPTION,
              stepId: first ?? "",
            }),
          ],
        }),
      );

      await expect.poll(() => startLesson.mock.calls.length).toBeGreaterThan(0);
      await expect.element(page.getByText("Reading it")).not.toBeInTheDocument();

      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("radio", { name: RIGHT_OPTION })).toBeChecked();
      await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
    },
  );

  it.each([
    {
      pairs: [
        { left: "2", right: "two" },
        { left: "2", right: "dos" },
        { left: "3", right: "three" },
      ],
      rightItems: ["dos", "three", "two"],
      side: "left",
    },
    {
      pairs: [
        { left: "two", right: "2" },
        { left: "dos", right: "2" },
        { left: "three", right: "3" },
      ],
      rightItems: ["2", "3", "2"],
      side: "right",
    },
  ])(
    "restores every saved match when labels repeat on the $side",
    async ({ pairs, rightItems }) => {
      const step = languageStep("matchColumns", { pairs });

      const matching = {
        ...step,
        exercise: { ...step.exercise, matchColumnsRightItems: rightItems },
      };

      const lesson = buildLesson([matching, teachingStep("explanation"), teachingStep("check")], {
        language: "pt",
        targetLanguage: "en",
      });

      const resume = [
        runAnswer({
          answer: { kind: "matchColumns", mistakes: 0, userPairs: pairs },
          stepId: matching.id,
        }),
      ];

      const adapters = buildAdapters(lesson, {
        startLesson: () => Promise.resolve(startedRun({ answers: resume })),
      });

      renderLessonPlayer({ adapters, lesson, resume });

      await page.getByRole("button", { name: "Previous screen" }).click();

      await Promise.all(
        pairs.flatMap(({ left, right }) =>
          [`${left}, matched with ${right}`, `${right}, matched with ${left}`].map((name) =>
            expect.element(page.getByRole("button", { exact: true, name })).toBeDisabled(),
          ),
        ),
      );

      await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
      expect(adapters.checkStep).not.toHaveBeenCalled();
    },
  );

  it("draws the pairs right and names no card when an old first try picked a removed one", async () => {
    const matching = activityStep({ content: activityContentFixtures.matchPairs });
    const lesson = buildLesson([matching, teachingStep("explanation"), teachingStep("check")]);

    const pairs = Object.fromEntries(
      activityContentFixtures.matchPairs.fields.pairs.map(({ id }) => [
        id,
        id === "a" ? "right-trap-0" : id,
      ]),
    );

    const saved = runAnswer({
      answer: { answer: { kind: "assignment", pairs }, kind: "activity" },
      isCorrect: false,
      stepId: matching.id,
    });

    const resume = [saved];

    const adapters = buildAdapters(lesson, {
      startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    });

    renderLessonPlayer({ adapters, lesson, resume });
    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect
      .element(page.getByRole("button", { name: "embarazada, matched with pregnant" }))
      .toHaveAttribute("data-state", "right");

    await expect.element(page.getByText(/You first matched/u)).not.toBeInTheDocument();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("shows a reopened step solver with the learner's wrong first pick", async () => {
    const solver = activityStep({ content: activityContentFixtures.stepSolver });
    const lesson = buildLesson([solver, teachingStep("explanation"), teachingStep("check")]);

    const resume = [
      runAnswer({
        answer: {
          answer: { kind: "assignment", pairs: { discount: "b", tax: "b" } },
          kind: "activity",
        },
        isCorrect: false,
        stepId: solver.id,
      }),
    ];

    const adapters = buildAdapters(lesson, {
      startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    });

    renderLessonPlayer({ adapters, lesson, resume });

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(page.getByText("Your first pick: Add the tax")).toBeVisible();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("reopens the saved SQL query read-only with the rows it returned", async () => {
    const query = "SELECT 7 AS answer";
    const editor = await reopenSql(query);

    await expect.element(editor).toHaveAttribute("readonly");
    await expect.element(editor).toHaveValue(query);
  });

  it("shows legacy rows without an empty query editor", async () => {
    const editor = await reopenSql();

    await expect.element(editor).not.toBeInTheDocument();
  });

  it("shows a reopened code runner's right output beside a program that prints it", async () => {
    const runner = activityStep({ content: activityContentFixtures.codeRunner });
    const lesson = buildLesson([runner, teachingStep("explanation"), teachingStep("check")]);

    const resume = [
      runAnswer({
        answer: { answer: { kind: "output", output: "5050" }, kind: "activity" },
        stepId: runner.id,
      }),
    ];

    const adapters = buildAdapters(lesson, {
      startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    });

    renderLessonPlayer({ adapters, lesson, resume });

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect
      .element(
        page
          .getByRole("group", { name: "Code" })
          .getByText("for n in range(1, 101):", { exact: true }),
      )
      .toBeVisible();
  });

  it("shows a reopened code tracer as its trace ended", async () => {
    const tracer = activityStep({ content: activityContentFixtures.codeTracer });
    const lesson = buildLesson([tracer, teachingStep("explanation"), teachingStep("check")]);

    const resume = [
      runAnswer({
        answer: { answer: { kind: "assignment", pairs: { "0": "b" } }, kind: "activity" },
        stepId: tracer.id,
      }),
    ];

    const adapters = buildAdapters(lesson, {
      startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    });

    renderLessonPlayer({ adapters, lesson, resume });

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(page.getByText("Step 4 of 4", { exact: true })).toBeVisible();
  });

  it("continues a lesson left days ago, with Hyperdrive counting only this sitting's answers", async () => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("check"),
      teachingStep("check"),
      teachingStep("check"),
    ]);

    const [first, second] = checkIds(lesson);
    const twoDaysAgo = 2 * 24 * 60;

    const resume = [
      runAnswer({ minutesAgo: twoDaysAgo, stepId: first ?? "" }),
      runAnswer({ minutesAgo: twoDaysAgo - 1, stepId: second ?? "" }),
    ];

    const adapters = buildAdapters(lesson, {
      startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    });

    renderLessonPlayer({ adapters, lesson, resume });

    await answerRight();

    await expect.element(page.getByText(/right in a row/u)).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();
    await answerRight();

    await expect.element(page.getByText(/right in a row/u)).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    expect(adapters.checkStep).toHaveBeenCalledTimes(2);
  });

  it("continues from the run's answers when only the server knew them", async () => {
    const lesson = createLesson();
    const [first] = checkIds(lesson);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        startLesson: () =>
          Promise.resolve(
            startedRun({ answers: [runAnswer({ isCorrect: false, stepId: first ?? "" })] }),
          ),
      }),
      lesson,
      takeNavigationStart: () => true,
    });

    await expect.element(page.getByText("Reading it")).toBeVisible();
  });

  it("makes Try again the lesson end's main action when the save never reached the server", async () => {
    const lesson = buildLesson([teachingStep("explanation")]);
    const finished = buildAdapters(lesson).completeLesson;

    const completeLesson = vi
      .fn<LessonPlayerAdapters["completeLesson"]>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockImplementation(finished);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { completeLesson }), lesson });

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Not saved yet")).toBeVisible();

    await expect.element(page.getByRole("button", { name: /^Try again/u })).toBeVisible();
    await expect.element(page.getByRole("link", { name: /^Continue/u })).not.toBeInTheDocument();

    await userEvent.keyboard("{Enter}");

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    await expect.element(page.getByRole("link", { name: /^Continue/u })).toBeVisible();
  });

  it("says the lesson is complete only once the server confirms, and finishes a failed save when the connection is back", async () => {
    const lesson = buildLesson([teachingStep("explanation")]);
    const finished = buildAdapters(lesson).completeLesson;
    const firstSave = Promise.withResolvers<never>();

    const completeLesson = vi
      .fn<LessonPlayerAdapters["completeLesson"]>()
      .mockReturnValueOnce(firstSave.promise)
      .mockImplementation(finished);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { completeLesson }), lesson });

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("heading", { name: "Saving your progress…" }))
      .toBeVisible();

    await expect
      .element(page.getByRole("heading", { name: "Lesson complete" }))
      .not.toBeInTheDocument();

    firstSave.reject(new TypeError("Failed to fetch"));

    await expect
      .element(page.getByRole("heading", { name: "Your lesson isn’t saved yet" }))
      .toBeVisible();

    await expect
      .element(page.getByRole("heading", { name: "Lesson complete" }))
      .not.toBeInTheDocument();

    globalThis.dispatchEvent(new Event("online"));

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    expect(completeLesson).toHaveBeenCalledTimes(2);
  });

  it("finishes without sending again an answer the run refused", async () => {
    const lesson = buildLesson([teachingStep("check")]);

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValue({ status: "refused" });

    const adapters = buildAdapters(lesson, { checkStep });

    renderLessonPlayer({ adapters, lesson });

    await answerRight();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    expect(checkStep).toHaveBeenCalledOnce();
    expect(adapters.completeLesson).toHaveBeenCalledOnce();
  });

  it("finishes a lesson left open overnight: idle time is sent as at most the answer limit", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const graded = buildAdapters(lesson).checkStep;

    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>((input) => {
      const { stepId, ...body } = input;
      const fits = lessonStepCheckInputSchema.safeParse({ ...body, timeZone: "UTC" }).success;
      return fits && stepId ? graded(input) : Promise.resolve({ status: "failed" });
    });

    const adapters = buildAdapters(lesson, { checkStep });
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });

    try {
      renderLessonPlayer({ adapters, lesson });

      await expect.element(page.getByText(QUESTION)).toBeVisible();

      vi.setSystemTime(Date.now() + TEN_HOURS_MS);
      await answerRight();
      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

      await expect.element(page.getByText("Not saved yet")).not.toBeInTheDocument();

      expect(checkStep).toHaveBeenCalledOnce();
      expect(checkStep.mock.calls[0]?.[0].durationMs).toBe(MAX_ANSWER_DURATION_MS);
    } finally {
      vi.useRealTimers();
    }
  });
});
