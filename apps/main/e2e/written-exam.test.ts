import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { prisma } from "@zoonk/db";
import { expect, test } from "./fixtures";
import { openAs } from "./study-day";
import { CRITERIA, WRITTEN_SPECIALTY } from "./written-exam-blueprint";
import {
  SHORT_TITLE,
  SHORT_TITLES,
  addGradedAnswer,
  addWritingDrill,
  addWrittenExamPrompts,
  createWrittenExamDay,
  useTodayExtraGrades,
} from "./written-exam-fixtures";

/** A signed answer graded in levels: every criterion strong, yet the notice's rule zeroes it. */
const LEVELS_ZERO_GRADE = {
  criteria: CRITERIA.map(({ id, text }) => ({
    comment: `Comment on ${text}.`,
    id,
    level: "strong",
    name: text,
    quote: null,
  })),
  errors: [],
  ignoredFrom: null,
  kind: "levels",
  nextStep: { criterionId: "", example: null, kind: "zero", quote: null, text: "", title: null },
  progress: null,
  zeroKind: "identification",
  zeroReason: "An answer with a signature or any mark that identifies the candidate scores zero.",
} satisfies WritingResult;

const DRAFT = "Internal control is done by each branch over its own acts.";
const MOCK_READ_AGAIN_MS = 15_000;

test.describe("Written exam practice", () => {
  test("Today's tap starts the written question, and its draft follows the learner to another device", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay();
    const page = await openAs(browser, day.user);

    try {
      await page.goto("/today");
      await page.getByRole("button", { name: "Start" }).click();

      await expect(page).toHaveURL(new RegExp(`/essay/${day.blockId}`, "u"));
      await expect(page.getByRole("heading", { level: 1, name: SHORT_TITLES })).toBeVisible();

      await page.getByRole("button", { exact: true, name: "Write" }).click();
      const field = page.getByLabel("Your answer");

      const saved = page.waitForResponse(
        (response) => response.request().method() === "PUT" && response.ok(),
      );

      await field.fill(DRAFT);

      await expect(page.getByText("about 1 of 30 lines")).toBeVisible();

      await saved;

      await expect
        .poll(async () => {
          const block = await prisma.studySessionBlock.findUniqueOrThrow({
            where: { id: day.blockId },
          });

          return JSON.stringify(block.payload).includes(DRAFT);
        })
        .toBe(true);

      const other = await openAs(browser, day.user);

      try {
        await other.goto("/today");

        await expect(
          other.getByRole("button", {
            exact: true,
            name: "Write the 30-line question, draft saved",
          }),
        ).toBeVisible();

        const resume = other.getByRole("button", { exact: true, name: "Continue" });

        await expect(resume).toHaveAccessibleDescription(
          /^Write the 30-line question ?, draft saved$/u,
        );

        await resume.click();

        await expect(other).toHaveURL(new RegExp(`/essay/${day.blockId}`, "u"));
        await expect(other.getByRole("button", { exact: true, name: "Write" })).toBeHidden();

        await other.getByRole("button", { exact: true, name: "Continue" }).click();

        await expect(other.getByLabel("Your answer")).toHaveValue(DRAFT);

        // E2E never reaches a model, so grading fails as an outage would and the text stays.
        await other.getByRole("button", { name: "Grade answer" }).click();

        await expect(
          other.getByText(/That didn't go through\. Your text is still here\./u),
        ).toBeVisible();

        await expect(other.getByLabel("Your answer")).toHaveValue(DRAFT);
      } finally {
        await other.context().close();
      }
    } finally {
      await page.context().close();
    }
  });

  test("a graded answer shows its range and marked errors, and a rewrite past the day's extra grades is refused before writing", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay();
    const [item] = day.items;

    if (!item) {
      throw new Error("Expected a prompt");
    }

    await addGradedAnswer({
      blockId: day.blockId,
      itemId: item.id,
      sessionId: day.sessionId,
      userId: day.user.id,
    });

    const page = await openAs(browser, day.user);

    try {
      await page.goto(`/essay/${day.blockId}`);

      await expect(
        page.getByRole("heading", { level: 1, name: /^Your answer\s*16–19\s*of 30$/u }),
      ).toBeVisible();

      await expect(
        page.getByText("Minimum to pass the written test: 50 of 100 points in total"),
      ).toBeVisible();

      await expect(page.getByText("17–19", { exact: true })).toBeVisible();

      // Two signed ends joined by a dash would read as a subtraction.
      await expect(page.getByText("−0.3 to −0.4", { exact: true })).toBeVisible();

      await expect(
        page.getByRole("list", { name: "Language errors" }).getByRole("listitem"),
      ).toHaveCount(1);

      await useTodayExtraGrades(day.user.id);
      await page.getByRole("button", { exact: true, name: "Rewrite" }).click();

      await expect(
        page.getByRole("heading", { level: 1, name: "No more grading today" }),
      ).toBeVisible();

      // Tomorrow's task is named as Today names it, never by the question's topic.
      await expect(page.getByText("Write the 30-line question")).toBeVisible();
      await expect(page.getByText(SHORT_TITLE)).toBeHidden();
      await expect(page.getByLabel("Rewrite what needs work")).toBeHidden();

      // The written test's page knows the day's grading is used, so it offers no tap to refuse.
      await page.goto("/plan/written-test");

      await expect(page.getByText("Back tomorrow: no more grading today")).toBeVisible();
      await expect(page.getByRole("button", { exact: true, name: "Write" })).toBeHidden();
    } finally {
      await page.context().close();
    }
  });

  test("an answer graded in levels that breaks a zero rule shows the zero and the notice's rule", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay();
    const [item] = day.items;

    if (!item) {
      throw new Error("Expected a prompt");
    }

    await addGradedAnswer({
      blockId: day.blockId,
      grade: LEVELS_ZERO_GRADE,
      itemId: item.id,
      sessionId: day.sessionId,
      userId: day.user.id,
    });

    const page = await openAs(browser, day.user);

    try {
      await page.goto(`/essay/${day.blockId}`);

      await expect(
        page.getByRole("heading", { level: 1, name: /^Your answer\s*0$/u }),
      ).toBeVisible();

      await expect(page.getByRole("note")).toHaveText(LEVELS_ZERO_GRADE.zeroReason);

      await expect(
        page.getByRole("heading", { level: 1, name: "Leave out anything that identifies you" }),
      ).toBeVisible();
    } finally {
      await page.context().close();
    }
  });

  test("a question still being written shows its own wait and revisiting its address starts nothing", async ({
    browser,
  }) => {
    const missing = await createWrittenExamDay({ prompts: false });
    const waiting = await openAs(browser, missing.user);

    try {
      // The run's model never answers in E2E, so the question stays in writing.
      await waiting.goto("/today");
      await waiting.getByRole("button", { name: "Start" }).click();

      await expect(waiting).toHaveURL(new RegExp(`/essay/${missing.blockId}$`, "u"));

      await expect(
        waiting.getByRole("heading", { level: 1, name: "Writing your question…" }),
      ).toBeVisible();

      // The run belongs to the tap, not the address: a reload shows the task and starts nothing.
      const starts: string[] = [];

      waiting.on("request", (request) => {
        if (request.method() === "POST" && request.url().endsWith("/starts")) {
          starts.push(request.url());
        }
      });

      await waiting.reload();

      await expect(
        waiting.getByRole("heading", { name: "Write the 30-line question" }),
      ).toBeVisible();

      await expect(waiting.getByRole("button", { exact: true, name: "Write" })).toBeVisible();
      expect(starts).toHaveLength(0);
    } finally {
      await waiting.context().close();
    }
  });

  test("the written test waits for its questions and starts on its own clock when ready", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay({ plus: true, prompts: false });
    const page = await openAs(browser, day.user);
    const mocks = () => prisma.mockExam.count({ where: { userId: day.user.id } });

    try {
      await page.clock.install();
      await page.goto("/mock/new");
      await page.getByRole("radio", { name: /^Written test/u }).click();
      const start = page.getByRole("button", { name: "Start" });
      await start.click();

      await expect(page.getByText("Getting this mock exam ready")).toBeVisible();

      await expect(page.getByRole("link", { name: "Keep studying" })).toHaveAttribute(
        "href",
        /\/today$/u,
      );

      await expect(start).toBeHidden();
      await expect(page).toHaveURL(/\/mock\/new$/u);
      await expect(mocks()).resolves.toBe(0);

      await expect(prisma.writingAdmission.count({ where: { userId: day.user.id } })).resolves.toBe(
        0,
      );

      await addWrittenExamPrompts(day);
      await page.clock.runFor(MOCK_READ_AGAIN_MS);

      await expect(start).toBeEnabled();
      await expect(mocks()).resolves.toBe(0);

      await start.click();

      await expect(page).toHaveURL(/\/mock\/[0-9a-f-]{36}/u);

      await expect(page.getByRole("timer", { name: "Time left" })).toHaveText(
        /^(?:3:30:00|3:29:[0-5]\d)$/u,
      );

      await expect(page.getByText(/^0 of (?<lines>30|60) lines$/u)).toBeVisible();
      await expect(page.getByText("1 of 2", { exact: true })).toBeVisible();
      await expect(page.getByText("Question 1 of 2", { exact: true })).toBeVisible();

      await page.getByRole("button", { exact: true, name: "Question 2" }).first().click();

      await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();
      await expect(page.getByText("Question 2 of 2", { exact: true })).toBeVisible();
    } finally {
      await page.context().close();
    }
  });

  test("a drill after a lesson has its own name, apart from the whole answer on the same task", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay();
    await addWritingDrill({ sessionId: day.sessionId, skillId: day.skillId });
    const page = await openAs(browser, day.user);

    try {
      await page.goto("/today");

      await expect(page.getByText("Short writing exercise").first()).toBeVisible();
      await expect(page.getByText("Write the 30-line question", { exact: true })).toBeVisible();
    } finally {
      await page.context().close();
    }
  });

  test("a task the exam's notice dropped leaves Today, and an old link to its start says so with nothing admitted", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay({ taskKey: "retired" });
    const drillId = await addWritingDrill({ sessionId: day.sessionId, skillId: day.skillId });
    const page = await openAs(browser, day.user);

    try {
      await page.goto("/today");

      await expect(page.getByText("Short writing exercise").first()).toBeVisible();
      await expect(page.getByText(/30-line question/u)).toBeHidden();

      // An old link to its start reads the learner's own day, which no longer lists it.
      await page.goto(`/essay/${day.blockId}`);

      await expect(
        page.getByRole("heading", { level: 1, name: "This question is no longer on your exam" }),
      ).toBeVisible();

      expect(await prisma.writingAdmission.count({ where: { userId: day.user.id } })).toBe(0);

      await page.getByRole("button", { exact: true, name: "Continue" }).click();

      await expect(page).toHaveURL(new RegExp(`/essay/${drillId}`, "u"));
    } finally {
      await page.context().close();
    }
  });

  test("a written mock with today's extra writing used says when it's back, before any wait", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay({ plus: true, prompts: false });
    await useTodayExtraGrades(day.user.id);
    const page = await openAs(browser, day.user);

    try {
      await page.goto("/mock/new");
      await page.getByRole("radio", { name: /^Written test/u }).click();
      await page.getByRole("button", { name: "Start" }).click();

      // Under each option with the written test, the way Today says it, and Start waits for another pick.
      await expect(page.getByText("Back tomorrow: no more grading today")).toHaveCount(2);
      await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();
      await expect(page.getByRole("link", { name: "Keep studying" })).toBeHidden();
      await expect(page).toHaveURL(/\/mock\/new$/u);
      await expect(prisma.mockExam.count({ where: { userId: day.user.id } })).resolves.toBe(0);

      await expect(
        prisma.goal.findUniqueOrThrow({ where: { id: day.goalId } }),
      ).resolves.toMatchObject({ requestedMock: null });

      await page.getByRole("radio", { name: /^Objective test/u }).click();

      await expect(page.getByRole("button", { name: "Start" })).toBeEnabled();
    } finally {
      await page.context().close();
    }
  });

  test("a written mock that needs a specialty takes the learner to Today's choice", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay({ plus: true, prompts: false, specialty: true });
    const page = await openAs(browser, day.user);

    try {
      await page.goto("/mock/new");
      const name = /^Written test/u;
      await page.getByRole("radio", { name }).click();

      await expect(page.getByRole("radio", { name })).toHaveAccessibleName(
        new RegExp(`Depends on your choice of ${WRITTEN_SPECIALTY}`, "u"),
      );

      await expect(page.getByRole("button", { name: "Start" })).toBeHidden();
      await expect(page.getByRole("link", { name: "Keep studying" })).toBeHidden();

      await page.getByRole("link", { name: "Choose on Today" }).click();

      await expect(page).toHaveURL(/\/today$/u);

      await expect(
        prisma.goal.findUniqueOrThrow({ where: { id: day.goalId } }),
      ).resolves.toMatchObject({ requestedMock: null });
    } finally {
      await page.context().close();
    }
  });
});
