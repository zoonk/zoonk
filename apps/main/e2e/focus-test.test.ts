import { randomUUID } from "node:crypto";
import { PROFILE_QUESTIONS } from "@zoonk/core/profile/questions/profile-question-rules";
import { prisma } from "@zoonk/db";
import { holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { pressArrived } from "./arrived-action";
import { type Page, expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import { stopTest, testQuestion } from "./onboarding-fixtures";
import { refuseStartAfterWait } from "./refused-start";

const CITATION = { passage: "passage", sourceId: "notice" };
const SUBJECTS = ["Portuguese", "Administrative law", "Statistics"];
const QUESTIONS_PER_SUBJECT = 2;
const DAYS_TO_EXAM = 60;

/** The wait checks every 3 s, and a check in flight as the questions land leaves them to the next. */
const NEXT_CHECK_TIMEOUT_MS = 10_000;

const AT_THE_TEST = [...PROFILE_QUESTIONS, "target", "targetDate", "level", "buddy"];

/**
 * Maps an exam goal's subjects to a plan. `written`: the plan's test questions are written.
 */
async function mapExamGoal({
  examBlueprintId,
  goalId,
  written = true,
}: {
  examBlueprintId: string;
  goalId: string;
  written?: boolean;
}) {
  const suffix = uniqueTag(6);

  const skills = await Promise.all(
    SUBJECTS.map((name) => skillFixture({ name: `${name} basics ${suffix}` })),
  );

  const plan = await planFixture({
    goalId,
    graph: {
      phases: [{ milestone: null, name: "Foundations" }],
      skills: skills.map((skill, index) => ({
        area: SUBJECTS[index] ?? "",
        lessons: 2,
        name: skill.name,
        phase: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
    placementPreparedAt: written ? new Date() : null,
  });

  await Promise.all([
    ...skills.map((skill, position) =>
      planItemFixture({ phase: 0, planId: plan.id, position, skillId: skill.id }),
    ),
    ...skills.flatMap((skill) =>
      Array.from({ length: written ? QUESTIONS_PER_SUBJECT : 0 }, () =>
        itemFixture({ content: choiceItemContent(), examBlueprintId, skillId: skill.id }),
      ),
    ),
  ]);
}

/**
 * `writingRunId`: its questions are still being written by that run, and the learner asked for the
 * test, so it opens on its wait. `mapped: false`: that run hasn't made the plan yet either.
 */
async function createExamGoalAtFocusTest(
  userId: string,
  { mapped = true, writingRunId = null }: { mapped?: boolean; writingRunId?: string | null } = {},
) {
  const blueprint = await examBlueprintFixture({
    name: `Analyst exam ${uniqueTag(6)}`,
    structure: {
      formats: [
        { citation: CITATION, description: "Two options", kind: "multipleChoice", options: 2 },
      ],
      mock: null,
      rules: [],
      subjects: SUBJECTS.map((name, index) => ({
        citation: CITATION,
        name,
        questions: (SUBJECTS.length - index) * 10,
        topics: [`${name} basics`],
        weight: null,
      })),
    },
  });

  const goal = await goalFixture({
    details: {
      answered: AT_THE_TEST,
      examName: blueprint.name,
      ...(writingRunId && { placementRequested: true }),
    },
    examBlueprintId: blueprint.id,
    generationRunId: writingRunId,
    kind: "exam",
    planRevealedAt: null,
    targetDate: new Date(Date.now() + DAYS_TO_EXAM * MS_PER_DAY),
    timezone: "UTC",
    title: blueprint.name,
    userId,
  });

  if (mapped) {
    await mapExamGoal({ examBlueprintId: blueprint.id, goalId: goal.id, written: !writingRunId });
  }

  return { ...goal, examBlueprintId: blueprint.id };
}

async function dropFirstAnswerResponse(page: Page) {
  let dropped = false;

  await page.route("**/*", async (route) => {
    const request = route.request();
    const isAction = request.method() === "POST" && request.headers()["next-action"];
    const isAnswer = (request.postData() ?? "").includes('"itemId"');

    if (!dropped && isAction && isAnswer) {
      dropped = true;
      // The server saves it, then receives the same request again before the browser recovers.
      await route.fetch();
      await route.fetch();
      await route.abort();
      return;
    }

    await route.fallback();
  });
}

/** The completion never reaches the server, while every placement read still does. Returns what lifts it. */
async function rejectCompletion(page: Page) {
  const anyRequest = "**/*";

  await page.route(anyRequest, async (route) => {
    const request = route.request();
    const isAction = request.method() === "POST" && request.headers()["next-action"];
    const isCompletion = (request.postData() ?? "").includes('"fromScratch"');

    if (isAction && isCompletion) {
      await route.abort();
      return;
    }

    await route.fallback();
  });

  return () => page.unroute(anyRequest);
}

const question = testQuestion;

async function loadSaved({ goalId, userId }: { goalId: string; userId: string }) {
  const [attempts, goal] = await Promise.all([
    prisma.attempt.findMany({ select: { itemId: true }, where: { userId } }),
    prisma.goal.findUniqueOrThrow({ select: { details: true }, where: { id: goalId } }),
  ]);

  return { attempts, details: goal.details };
}

test.describe("An exam's Focus test in onboarding", () => {
  test("counts an answer once on a bad connection, picks up after a reload and leads to the plan", async ({
    noProgressUser,
    userWithoutProgress: page,
  }, testInfo) => {
    const goal = await createExamGoalAtFocusTest(noProgressUser.id);
    await dropFirstAnswerResponse(page);

    await page.goto(`/start/${goal.id}`);

    await expect(page.getByRole("radio", { name: /Focus test/u })).toBeChecked();

    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(question(page, 1)).toBeVisible();

    // A fast Enter must work on the first frame of the new question.
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const second = document.querySelector('[role="progressbar"][aria-label^="Question 2 of"]');

        if (second?.checkVisibility()) {
          const button = document.querySelector('[data-slot="question-dont-know"]');

          document.documentElement.dataset.readyOnArrival = String(
            button && !button.matches(':disabled, [aria-disabled="true"]'),
          );

          observer.disconnect();
        }
      });

      observer.observe(document.body, { attributes: true, childList: true, subtree: true });
    });

    // The answer reached the server and only its reply was lost, so a read finds the test moved on.
    await page.getByRole("button", { name: "I don’t know yet" }).click();

    await expect(question(page, 2)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-ready-on-arrival", "true");

    await page.screenshot({ path: testInfo.outputPath("focus-recovered.png") });

    await expect(page.getByRole("alert").filter({ hasText: "Not saved yet" })).toBeHidden();

    const other = await page.context().newPage();
    await other.goto(`/start/${goal.id}`);

    await expect(question(other, 2)).toBeVisible();

    const release = await holdScripts(page);
    await page.reload({ waitUntil: "domcontentloaded" });

    await expect(question(page, 2)).toBeVisible();

    const answer = page.getByRole("radio", { name: "Right answer" });
    await answer.click();
    await release();

    await expect(answer).toBeChecked();

    // This answer never reaches the server. Reopening must keep the pick and its original duration.
    const sends: string[] = [];

    await page.route("**/*", async (route) => {
      const request = route.request();
      const body = request.postData() ?? "";

      if (request.headers()["next-action"] && body.includes('"itemId"')) {
        sends.push(body);

        if (sends.length === 1) {
          await route.abort();
          return;
        }
      }

      await route.fallback();
    });

    await page.getByRole("button", { exact: true, name: "Confirm" }).click();
    const retry = page.getByRole("button", { exact: true, name: "Try again" });

    await expect(retry).toBeVisible();

    await page.reload();

    await expect(retry).toBeVisible();
    await expect(answer).toBeChecked();
    await expect(page.getByRole("button", { name: "I don’t know yet" })).toBeDisabled();

    await retry.click();

    await expect(question(page, 3)).toBeVisible();
    expect(sends).toHaveLength(2);
    expect(sends[1]).toBe(sends[0]);

    // A stop on the old question must follow the other device, leaving the sitting open.
    await stopTest(other);

    await expect(question(other, 3)).toBeVisible();

    await other.screenshot({ path: testInfo.outputPath("focus-after-stop.png") });
    await other.close();

    await stopTest(page);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Choosing your first lessons" }),
    ).toBeVisible();

    const saved = await loadSaved({ goalId: goal.id, userId: noProgressUser.id });

    expect(saved.attempts).toHaveLength(2);
    expect(new Set(saved.attempts.map((attempt) => attempt.itemId)).size).toBe(2);
    expect(saved.details).toMatchObject({ answered: expect.arrayContaining(["placement"]) });
  });
});

test("a start that doesn't go through once the questions are written offers Try again", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const runId = `e2e-focus-test-${randomUUID()}`;

  const goal = await createExamGoalAtFocusTest(noProgressUser.id, {
    mapped: false,
    writingRunId: runId,
  });

  await followRun({
    events: [{ entityId: goal.id, status: "started", step: "preparePlacement" }],
    page,
    runId,
  });

  await page.goto(`/start/${goal.id}`);

  await expect(page.getByText("Getting your test ready")).toBeVisible();

  const refused = await refuseStartAfterWait({
    goalId: goal.id,
    page,
    writeQuestions: () => mapExamGoal({ examBlueprintId: goal.examBlueprintId, goalId: goal.id }),
  });

  await pressArrived(page.getByRole("button", { exact: true, name: "Start" }), {
    timeout: NEXT_CHECK_TIMEOUT_MS,
  });

  await expect.poll(refused).toBe(true);

  await expect(
    page.getByRole("alert").filter({ hasText: "Something went wrong on our side" }),
  ).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Try again" }).click();

  await expect(question(page, 1)).toBeVisible();
});

test("a skip that doesn't save says so on the wait for questions, and the same button retries it", async ({
  noProgressUser,
  userWithoutProgress: page,
}) => {
  const runId = `e2e-focus-test-${randomUUID()}`;
  const goal = await createExamGoalAtFocusTest(noProgressUser.id, { writingRunId: runId });

  await followRun({
    events: [
      { entityId: goal.id, status: "started", step: "preparePlacement" },
      { entityId: goal.id, reason: "aiGenerationFailed", status: "error", step: "workflowError" },
    ],
    page,
    runId,
  });

  const allowCompletion = await rejectCompletion(page);
  await page.goto(`/start/${goal.id}`);

  await expect(
    page.getByRole("alert").filter({ hasText: "Something went wrong on our side" }),
  ).toBeVisible();

  const skip = page.getByRole("button", { exact: true, name: "Skip" });
  await skip.click();

  await expect(page.getByRole("alert").filter({ hasText: "That didn’t save." })).toBeVisible();
  await expect(skip).toBeEnabled();

  await allowCompletion();
  await skip.click();

  // The skip saved, so onboarding goes on to the plan, whose setup run is the one that failed.
  await expect(skip).toBeHidden();

  await expect(
    page.getByRole("alert").filter({ hasText: "Something went wrong on our side" }),
  ).toBeVisible();

  await expect(page.getByRole("button", { exact: true, name: "Try again" })).toBeVisible();
});
