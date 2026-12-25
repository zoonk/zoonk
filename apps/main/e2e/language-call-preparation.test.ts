import { setTimeout as delay } from "node:timers/promises";
import { type Page } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { expect, test } from "./fixtures";
import { type StreamEvent } from "./generation-run";
import { createLanguageLearner } from "./language-learner";
import { answerLiveCalls } from "./live-peer";
import { openAs } from "./study-flow";

const B1_SCORE = 2;
const CONNECT_MS = 2500;

async function createB1Learner() {
  const learner = await createLanguageLearner({ withSubscription: true });
  const { user } = learner;

  await db
    .insert(tables.languageSkillLevels)
    .values({
      language: "en",
      score: B1_SCORE,
      skill: "speaking",
      startScore: B1_SCORE,
      userId: user.id,
    });

  return learner;
}

async function createUnwrittenCheckpoint() {
  const { checkpoints, goal, renting, user } = await createB1Learner();
  const [, boss] = checkpoints;
  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    kind: "checkpoint",
    payload: {
      checkpoint: {
        kind: "boss",
        mock: false,
        passMark: 0,
        rematch: false,
        timeLimitMinutes: null,
      },
      planItemId: boss?.id,
    },
    sessionId: session.id,
  });

  return { block, renting, user };
}

async function writeB1Call(chapterId: string) {
  await db
    .insert(tables.conversationScenarios)
    .values({
      chapterId,
      content: RENTING_SCENARIO,
      level: "B1",
      model: "test",
      promptVersion: "test",
      runId: "test",
    });
}

const RUN_EVENTS = "**/v1/generations/*/events**";
const RUN_STATUS = /\/v1\/generations\/[^/]+$/u;

function stream(events: StreamEvent[]) {
  return {
    body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    contentType: "text/event-stream",
    status: 200,
  };
}

/** E2E runs wait on a model that never answers, so the test plays the run's end. */
async function playCallRuns(page: Page) {
  const run = { failing: true, written: Promise.withResolvers<null>() };

  await page.route(RUN_EVENTS, async (route) => {
    if (run.failing) {
      await route.fulfill(
        stream([{ reason: "aiGenerationFailed", status: "error", step: "workflowError" }]),
      );

      return;
    }

    await run.written.promise;

    await route.fulfill(
      stream([
        { status: "started", step: "writeCall" },
        { status: "completed", step: "callReady" },
      ]),
    );
  });

  await page.route(RUN_STATUS, (route) =>
    route.fulfill({ json: { status: run.failing ? "failed" : "completed" }, status: 200 }),
  );

  return run;
}

test.describe("Language calls written ahead", () => {
  test("a private situation stays out of the address, waits for Call after writing, then connects on the first tap", async ({
    browser,
  }) => {
    const { user } = await createLanguageLearner();
    const page = await openAs(browser, user);
    await answerLiveCalls(page, "answers");

    // As slow as a real connection, so whatever else the page loads arrives while it rings.
    await page.route("**/live-session/**", async (route) => {
      await delay(CONNECT_MS);
      await route.continue();
    });

    const run = await playCallRuns(page);
    run.failing = false;

    await page.goto("/speaking");
    await page.getByRole("link", { name: "Choose a situation" }).click();
    await page.getByRole("button", { name: "Order breakfast" }).click();

    const input = page.getByRole("textbox", { name: "Choose a situation" });

    await expect(input).toHaveValue("Order breakfast");

    await input.fill("Renting");
    await page.getByRole("button", { name: "Get the call ready" }).click();

    await expect(page.getByText("Getting your call ready")).toBeVisible();
    await expect(page).not.toHaveURL(/Renting/u);

    const saved = foundRow(
      await db.query.learnerCallScenarios.findFirst({
        where: { situation: "Renting", userId: user.id },
      }),
    );

    await db
      .update(tables.learnerCallScenarios)
      .set({ content: RENTING_SCENARIO, generatedAt: new Date() })
      .where(eq(tables.learnerCallScenarios.id, saved.id));

    run.written.resolve(null);

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(saved.scenarioId, "u"));
    await expect(page).not.toHaveURL(/Renting/u);

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);

    await page.getByRole("button", { name: "Call Linda" }).click();

    await expect(
      page.getByRole("log", { name: "Conversation" }).getByText(RENTING_SCENARIO.openingLine),
    ).toBeVisible();

    await expect(page).toHaveURL(/\/conversation\//u);

    // The first tap's own connection: reading the page again under the call would have ended it.
    await expect(
      db.query.liveCallConnections.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([{ state: "live" }]);

    await page.context().close();
  });

  test("a checkpoint whose call isn't written yet waits for it, can try again, then opens", async ({
    browser,
  }) => {
    const { block, renting, user } = await createUnwrittenCheckpoint();
    const page = await openAs(browser, user);
    const run = await playCallRuns(page);

    await page.goto(`/checkpoint/${block.id}`);
    await page.getByRole("button", { exact: true, name: "Get the call ready" }).click();

    await expect(page.getByText("Something went wrong on our side")).toBeVisible();

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ startedAt: null, status: "active" });

    run.failing = false;
    await page.getByRole("button", { name: "Try again" }).click();

    await expect(page.getByText("Getting your call ready")).toBeVisible();

    await writeB1Call(renting.id);
    run.written.resolve(null);

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "active" });

    await page.context().close();
  });
});
