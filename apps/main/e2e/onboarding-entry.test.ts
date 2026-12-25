import { db, eq, foundRow, tables } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { type Page, expect, test } from "./fixtures";
import { stopRuns } from "./generation-run";
import { personalizeGoal, reachGoalOverview } from "./onboarding-fixtures";

type Understanding = Parameters<typeof goalUnderstandingFixture>[0]["result"];

const DRAFT_URL = /\/start\?draft=[0-9a-f-]{36}$/u;

const FAILED_READ = /^Something went wrong on our side$/u;

function uniqueWords(words: string) {
  return `${words} ${uniqueTag()}`;
}

async function sendGoal(page: Page, goal: string) {
  await page.goto("/start");
  await page.getByRole("textbox", { name: "I want to" }).fill(goal);
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
}

async function findDraft(prompt: string) {
  return db.query.onboardingDrafts.findFirst({ where: { prompt } }).then(foundRow);
}

const QUANTUM: Understanding = {
  goals: [
    {
      countryDependent: false,
      kind: "learn",
      subject: "quantum physics",
      subjectIsDiscipline: true,
      title: "Understand quantum physics",
    },
  ],
  route: "goals",
};

test.describe("Sending a goal", () => {
  test("a link with a goal only fills the box: nothing is read until the learner sends it", async ({
    page,
  }) => {
    await page.goto("/start?goal=learn+to+cook+for+my+family");

    await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue(
      "learn to cook for my family",
    );

    await expect(page.getByRole("heading", { name: "What do you want to learn?" })).toBeVisible();

    await expect
      .poll(() =>
        db.$count(
          tables.onboardingDrafts,
          eq(tables.onboardingDrafts.prompt, "learn to cook for my family"),
        ),
      )
      .toBe(0);
  });

  test("Back restores a goal while it is being sent and the late response leaves it editable", async ({
    page,
  }) => {
    const goal = uniqueWords("understand quantum physics, still editing");
    await goalUnderstandingFixture({ goal, result: QUANTUM, userId: await ensureGuest(page) });
    const release = Promise.withResolvers<null>();
    const posted = Promise.withResolvers<null>();

    await page.route(
      (url) => url.pathname.endsWith("/start"),
      async (route) => {
        if (route.request().method() === "POST") {
          posted.resolve(null);
          await release.promise;
        }

        await route.fallback();
      },
    );

    await sendGoal(page, goal);
    await posted.promise;
    const input = page.getByRole("textbox", { name: "I want to" });

    await page
      .getByRole("button", { exact: true, name: "Back to What do you want to learn?" })
      .click();

    await expect(input).toHaveValue(goal);

    await input.fill("My next goal");

    const response = page.waitForResponse(
      (reply) =>
        reply.request().method() === "POST" && new URL(reply.url()).pathname.endsWith("/start"),
    );

    release.resolve(null);
    const postedResponse = await response;
    await postedResponse.finished();

    await expect(input).toHaveValue("My next goal");
    await expect(page.getByRole("button", { exact: true, name: "Continue" })).toBeEnabled();
  });

  test("Back waits while the goal is being made, so its setup never opens over the box", async ({
    page,
  }) => {
    const goal = uniqueWords("understand quantum physics, made once");
    await goalUnderstandingFixture({ goal, result: QUANTUM, userId: await ensureGuest(page) });
    await sendGoal(page, goal);
    await reachGoalOverview(page);

    await expect(page.getByRole("heading", { level: 1, name: "Quantum physics" })).toBeVisible();

    const release = Promise.withResolvers<null>();

    await page.route(
      (url) => url.pathname.endsWith("/start"),
      async (route) => {
        if (route.request().method() === "POST") {
          await release.promise;
        }

        await route.fallback();
      },
    );

    await personalizeGoal(page);

    await expect(page.getByRole("button", { name: /^Back\b/u })).toBeDisabled();

    release.resolve(null);

    await expect(page).toHaveURL(/\/start\/[0-9a-f-]{36}(?:\?tailor=true)?$/u);

    const first = page.url();
    await page.getByRole("button", { name: "Back to Quantum physics" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(first);
    await expect(db.$count(tables.goals, eq(tables.goals.prompt, goal))).resolves.toBe(1);
  });
});

test.describe("Coming back", () => {
  test("a refreshed question draft waits for Explain it instead of starting new work", async ({
    page,
  }) => {
    const question = uniqueWords("why does ice float on water?");
    await sendGoal(page, question);

    await expect(page).toHaveURL(DRAFT_URL);

    const draft = await findDraft(question);

    await db
      .update(tables.onboardingDrafts)
      .set({
        status: "understood",
        understanding: { question: "Why ice floats", status: "explain" },
      })
      .where(eq(tables.onboardingDrafts.id, draft.id));

    await page.reload();

    await expect(page.getByRole("button", { exact: true, name: "Explain it" })).toBeVisible();
    await expect(page).toHaveURL(DRAFT_URL);
    await expect(db.$count(tables.goals, eq(tables.goals.prompt, question))).resolves.toBe(0);

    await page.getByRole("button", { exact: true, name: "Explain it" }).click();

    await expect(page).toHaveURL(/\/explain\/[0-9a-f-]{36}$/u);
    await expect(page.getByRole("heading", { name: "Why ice floats" })).toBeVisible();
    await expect(db.$count(tables.goals, eq(tables.goals.prompt, question))).resolves.toBe(1);
  });

  test("a guest returning to Today can start fresh or continue the same goal", async ({ page }) => {
    const goal = uniqueWords("understand quantum physics, back later");
    const box = page.getByRole("textbox", { name: "I want to" });
    const offer = page.getByRole("region", { name: "A goal you started" });
    await goalUnderstandingFixture({ goal, result: QUANTUM, userId: await ensureGuest(page) });

    await page.goto("/");

    await expect(page).toHaveURL(/\/today$/u);

    await box.fill(goal);
    await page.getByRole("button", { name: "Build my plan" }).click();

    await expect(page).toHaveURL(/\/today\?draft=[0-9a-f-]{36}$/u);

    await reachGoalOverview(page);

    await expect(page.getByText("Quantum physics", { exact: true })).toBeVisible();

    const draft = await findDraft(goal);

    await page.reload();

    await expect(page.getByRole("heading", { name: "Quantum physics" })).toBeVisible();

    await page
      .getByRole("button", { exact: true, name: "Back to What do you want to learn?" })
      .click();

    await expect(box).toHaveValue(goal);
    await expect(offer).toHaveCount(0);

    await page.goto("/");

    await expect(page).toHaveURL(/\/today$/u);
    await expect(box).toHaveValue("");
    // The card starts their words with a capital.
    await expect(offer.getByText(goal)).toBeVisible();

    await offer.getByRole("link", { name: "Continue" }).click();

    await expect(page).toHaveURL(`/start?draft=${draft.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Quantum physics" })).toBeVisible();
  });

  test("an answer travels with the original goal and replaces the pending question", async ({
    page,
  }) => {
    const goal = uniqueWords("help me prepare for my exam on December 10");
    await stopRuns({ page });
    await sendGoal(page, goal);

    await expect(page).toHaveURL(DRAFT_URL);

    const draft = await findDraft(goal);

    await db
      .update(tables.onboardingDrafts)
      .set({
        status: "understood",
        understanding: { choices: [], question: "Which exam are you taking?", status: "unclear" },
      })
      .where(eq(tables.onboardingDrafts.id, draft.id));

    await page.reload();

    await expect(page.getByRole("heading", { name: "Which exam are you taking?" })).toBeVisible();

    const words = page.getByRole("textbox", { name: "Which exam are you taking?" });
    const ownWords = page.getByRole("textbox", { name: "In your own words" });
    const send = page.getByRole("button", { name: "Continue" });

    await expect(words).toHaveValue("");
    await expect(send).toBeDisabled();

    await words.fill("IELTS");
    await send.click();

    await expect
      .poll(() => findDraft(goal))
      .toMatchObject({
        clarifications: [{ answer: "IELTS", choices: [], question: "Which exam are you taking?" }],
      });

    await expect(
      db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.id, draft.id)),
    ).resolves.toBe(0);

    const next = await findDraft(goal);

    await expect(page).toHaveURL(`/start?draft=${next.id}`);
    await expect(page.getByText(FAILED_READ)).toBeVisible();

    await page.getByRole("button", { name: "Back to Which exam are you taking?" }).click();

    await expect(words).toHaveValue("IELTS");

    await send.click();

    await expect(page.getByText(FAILED_READ)).toBeVisible();

    await expect(
      db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.prompt, goal)),
    ).resolves.toBe(1);

    await db
      .update(tables.onboardingDrafts)
      .set({
        status: "understood",
        understanding: {
          choices: ["Academic", "General Training"],
          question: "Which IELTS test?",
          status: "unclear",
        },
      })
      .where(eq(tables.onboardingDrafts.id, next.id));

    await page.reload();
    await page.getByRole("radio", { name: "Something else" }).click();
    await ownWords.fill("IELTS Life Skills");

    await expect(send).toBeEnabled();

    await page.getByRole("button", { name: "Back to Which exam are you taking?" }).click();

    await expect(words).toHaveValue("IELTS");

    await send.click();

    await expect(page.getByRole("heading", { name: "Which IELTS test?" })).toBeVisible();
    await expect(page).toHaveURL(`/start?draft=${next.id}`);

    await page.getByRole("button", { name: "Back to Which exam are you taking?" }).click();
    await words.fill("TOEFL");
    await send.click();

    await expect
      .poll(() => findDraft(goal))
      .toMatchObject({
        clarifications: [{ answer: "TOEFL", choices: [], question: "Which exam are you taking?" }],
      });
  });

  test("a start that failed offers to try again, which moves on once the words can be read, and a refresh follows a read to the card", async ({
    page,
  }) => {
    const goal = uniqueWords("learn to juggle five balls");
    const resumeReads = await stopRuns({ page });
    await sendGoal(page, goal);

    await expect(page).toHaveURL(DRAFT_URL);
    await expect(page.getByText(FAILED_READ)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

    await resumeReads();

    const draft = await findDraft(goal);

    const understanding = {
      goals: [
        {
          draft: {
            details: { onboardingId: draft.id, subject: "juggling" },
            kind: "learn",
            language: "en",
            prompt: goal,
            title: "Juggle five balls",
          },
          examDates: [],
          subjectIsDiscipline: false,
        },
      ],
      status: "goals",
    };

    await db
      .update(tables.onboardingDrafts)
      .set({ status: "understood", understanding })
      .where(eq(tables.onboardingDrafts.id, draft.id));

    await page.getByRole("button", { name: "Try again" }).click();
    await reachGoalOverview(page);

    await expect(page.getByText("Juggling", { exact: true })).toBeVisible();

    await db
      .update(tables.onboardingDrafts)
      .set({ status: "understanding", understanding: null })
      .where(eq(tables.onboardingDrafts.id, draft.id));

    const release = Promise.withResolvers<null>();

    // The first send's real run can still save its id on the draft at any moment, so the reload follows that run.
    await page.route(`**/v1/generations/${draft.runId}/events**`, async (route) => {
      await release.promise;

      await db
        .update(tables.onboardingDrafts)
        .set({ status: "understood", understanding })
        .where(eq(tables.onboardingDrafts.id, draft.id));

      const events = [
        { status: "started", step: "readGoal" },
        { status: "completed", step: "readGoal" },
        { entityId: draft.id, status: "completed", step: "understandingReady" },
      ];

      await route.fulfill({
        body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
        contentType: "text/event-stream",
        status: 200,
      });
    });

    await page.reload();

    await expect(page.getByRole("heading", { name: "Understanding your goal" })).toBeVisible();

    release.resolve(null);

    await expect(page.getByRole("heading", { level: 1, name: "Juggling" })).toBeVisible();
  });
});
