import { type Browser, type Page } from "@playwright/test";
import { db, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { type E2EUser, createE2EUser } from "@zoonk/e2e/fixtures/users";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";

const ENGLISH = {
  kind: "language",
  subject: "English",
  targetLanguage: "en",
  title: "Learn English",
};

const STATISTICS = { kind: "learn", subject: "Statistics", title: "Learn statistics" };

const LOCKED_NOTE = /More goals at once need a subscription/u;

const FULL = "That’s all the goals you can study at once";

async function createLearnerFollowing(count: number) {
  const user = await createE2EUser(getBaseURL());

  const followed = await Promise.all(
    Array.from({ length: count }, (_, index) =>
      goalFixture({ title: `Followed goal ${index + 1}`, userId: user.id }),
    ),
  );

  await Promise.all([
    ...followed.map((goal) => planFixture({ goalId: goal.id })),
    learningProfileFixture({ activeGoalId: followed[0]?.id ?? null, userId: user.id }),
  ]);

  return { followed, user };
}

async function typeCard({ page, userId }: { page: Page; userId: string }) {
  const words = `learn english and statistics, 30 min a day ${uniqueTag()}`;

  await goalUnderstandingFixture({
    goal: words,
    result: {
      goals: [
        {
          ...ENGLISH,
          countryDependent: false,
          kind: "language",
          ownLevel: "basic",
          subjectIsDiscipline: false,
        },
        {
          ...STATISTICS,
          countryDependent: false,
          kind: "learn",
          ownLevel: "none",
          subjectIsDiscipline: true,
        },
      ],
      route: "goals",
    },
    userId,
  });

  await page.goto("/start");
  await page.getByRole("textbox", { name: "I want to" }).fill(words);
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Here’s what we understood" })).toBeVisible();

  return words;
}

async function openCard({ browser, user }: { browser: Browser; user: E2EUser }) {
  const page = await openAs(browser, user);
  const words = await typeCard({ page, userId: user.id });
  return { page, words };
}

async function createLearnerWithWaitingGoal() {
  const { user } = await createLearnerFollowing(2);
  const prompt = `learn english and statistics ${uniqueTag()}`;

  const draft = foundRow(
    await db
      .insert(tables.onboardingDrafts)
      .values({ language: "en", prompt, status: "understood", timeZone: "UTC", userId: user.id })
      .returning(),
  );

  const toCardGoal = ({ subject, ...goal }: typeof ENGLISH | typeof STATISTICS) => ({
    draft: { details: { onboardingId: draft.id, subject }, language: "en", prompt, ...goal },
    examDates: [],
    subjectIsDiscipline: false,
  });

  await db
    .update(tables.onboardingDrafts)
    .set({
      understanding: { goals: [toCardGoal(ENGLISH), toCardGoal(STATISTICS)], status: "goals" },
    })
    .where(eq(tables.onboardingDrafts.id, draft.id));

  const english = await goalFixture({
    details: { onboardingId: draft.id },
    kind: "language",
    targetLanguage: "en",
    title: ENGLISH.title,
    userId: user.id,
  });

  await Promise.all([
    planFixture({ goalId: english.id }),
    db
      .update(tables.userLearningProfiles)
      .set({ activeGoalId: english.id })
      .where(eq(tables.userLearningProfiles.userId, user.id)),
  ]);

  return { draft, english, user };
}

test.describe("Goals typed together beyond the goals the free plan follows at once", () => {
  test("with room for one more goal, the card starts the first goal and locks the second", async ({
    browser,
  }) => {
    const { user } = await createLearnerFollowing(2);
    const { page, words } = await openCard({ browser, user });

    await expect(
      page.getByRole("main").getByText(STATISTICS.subject, { exact: true }),
    ).toBeVisible();

    await expect(page.getByText(LOCKED_NOTE)).toBeVisible();

    await page.getByRole("button", { name: "Looks right" }).click();

    await expect(page).toHaveURL(/\/start\/[0-9a-f-]{36}$/u);

    await expect(
      db.query.goals.findMany({ columns: { title: true }, where: { prompt: words } }),
    ).resolves.toStrictEqual([{ title: ENGLISH.title }]);

    await page.context().close();
  });

  test("a card whose last slot went elsewhere shows the plan's limit once refused, and starts again after a pause", async ({
    browser,
  }) => {
    const { user } = await createLearnerFollowing(2);
    const { page } = await openCard({ browser, user });
    const elsewhere = await goalFixture({ title: "Started in another tab", userId: user.id });
    await planFixture({ goalId: elsewhere.id });

    await page.getByRole("button", { name: "Looks right" }).click();

    await expect(page.getByText(FULL, { exact: true })).toBeVisible();
    await expect(page.getByText(LOCKED_NOTE)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Looks right" })).toHaveCount(0);

    await page.getByRole("link", { name: "See plan" }).click();
    await page.getByRole("button", { name: "Plan options" }).click();
    await page.getByRole("menuitem", { name: "Pause goal" }).click();

    await expect(page.getByRole("button", { exact: true, name: "Resume" })).toBeVisible();

    await page.goBack();

    await expect(page.getByRole("button", { name: "Looks right" })).toBeVisible();
    await expect(page.getByText(FULL, { exact: true })).toHaveCount(0);
    await expect(page.getByText(LOCKED_NOTE)).toBeVisible();

    await page.context().close();
  });

  test("a refused resume works on returning to Plan after pausing another goal", async ({
    browser,
  }) => {
    const { user } = await createLearnerFollowing(3);

    const paused = await goalFixture({
      status: "paused",
      title: "Learn photography",
      userId: user.id,
    });

    await planFixture({ goalId: paused.id });

    await db
      .update(tables.userLearningProfiles)
      .set({ activeGoalId: paused.id })
      .where(eq(tables.userLearningProfiles.userId, user.id));

    const page = await openAs(browser, user);
    const resume = page.getByRole("button", { exact: true, name: "Resume" });
    await page.goto("/plan");
    await resume.click();
    await page.getByRole("button", { exact: true, name: "Your goals" }).click();
    await page.getByRole("menuitemradio", { name: "Followed goal 2" }).click();
    const switcher = page.getByRole("button", { name: /^Followed goal 2.*Switch goal$/u });

    await expect(switcher).toBeVisible();

    await page.getByRole("button", { name: "Plan options" }).click();
    await page.getByRole("menuitem", { name: "Pause goal" }).click();

    await expect(resume).toBeVisible();

    await switcher.click();
    await page.getByRole("menuitemradio", { name: /Learn photography/u }).click();

    await expect(
      page.getByRole("button", { name: /^Learn photography.*Switch goal$/u }),
    ).toBeVisible();

    await resume.click();

    await expect(resume).toBeHidden();

    await expect(
      db.query.goals.findFirst({ where: { id: paused.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "active" });

    await page.context().close();
  });

  test("the waiting goal sits in the goal switcher, waiting for room on Free and started from there with Plus", async ({
    browser,
  }) => {
    const { draft, user } = await createLearnerWithWaitingGoal();
    const page = await openAs(browser, user);

    await page.goto("/today");

    const switcher = page.getByRole("button", { name: /^Learn English.*Switch goal$/u });
    await switcher.click();

    await expect(
      page.getByRole("menuitem", { name: `${STATISTICS.subject} Pause a goal to start it` }),
    ).toBeVisible();

    await db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" });

    await page.reload();
    await switcher.click();
    await page.getByRole("menuitem", { name: `${STATISTICS.subject} Ready to start` }).click();

    await expect(page).toHaveURL(/\/start\/[0-9a-f-]{36}$/u);

    await expect(
      db.$count(
        tables.goals,
        matching.goals({
          RAW: (row) => jsonAt(row.details, ["onboardingId"]).eq(draft.id),
          title: STATISTICS.title,
        }),
      ),
    ).resolves.toBe(1);

    await page.context().close();
  });

  test("a Free learner pauses a goal from the waiting goal's row, and the waiting goal starts", async ({
    browser,
  }) => {
    const { draft, english, user } = await createLearnerWithWaitingGoal();
    const page = await openAs(browser, user);

    await page.goto("/today");

    const switcher = page.getByRole("button", { name: /^Learn English.*Switch goal$/u });
    await switcher.click();

    await page
      .getByRole("menuitem", { name: `${STATISTICS.subject} Pause a goal to start it` })
      .click();

    const sheet = page.getByRole("dialog", { name: `Make room for ${STATISTICS.subject}` });

    await expect(sheet.getByRole("link", { name: "Subscribe" })).toHaveAttribute(
      "href",
      /\/subscription$/u,
    );

    await sheet.getByRole("button", { name: `Pause ${ENGLISH.title}` }).click();

    await expect(page).toHaveURL(/\/start\/[0-9a-f-]{36}$/u);
    await expect(sheet).toHaveCount(0);

    await expect(
      db.query.goals.findMany({
        columns: { status: true, title: true },
        orderBy: { createdAt: "asc" },
        where: {
          OR: [
            { id: english.id },
            { RAW: (row) => jsonAt(row.details, ["onboardingId"]).eq(draft.id) },
          ],
        },
      }),
    ).resolves.toStrictEqual([
      { status: "paused", title: ENGLISH.title },
      { status: "active", title: STATISTICS.title },
    ]);

    await page.context().close();
  });

  test("a learner over the limit after sign-in pauses goals in one sheet until the waiting goal starts", async ({
    browser,
  }) => {
    const { draft, english, user } = await createLearnerWithWaitingGoal();
    const brought = await goalFixture({ title: "Brought from a guest session", userId: user.id });
    await planFixture({ goalId: brought.id });

    const page = await openAs(browser, user);
    await page.goto("/today");

    const switcher = page.getByRole("button", { name: /^Learn English.*Switch goal$/u });
    await switcher.click();
    await page.getByRole("menuitem", { name: `${STATISTICS.subject} Make room` }).click();

    const sheet = page.getByRole("dialog", { name: `Make room for ${STATISTICS.subject}` });

    await expect(
      sheet.getByText("You can study up to 3 goals at once. Pause 2 to start this one."),
    ).toBeVisible();

    await sheet.getByRole("button", { name: `Pause ${brought.title}` }).click();

    await expect(
      sheet.getByText(
        "That’s as many goals as you can study at once. Pause one to start this one.",
      ),
    ).toBeVisible();

    await expect(sheet.getByRole("button", { name: `Pause ${brought.title}` })).toHaveCount(0);

    await sheet.getByRole("button", { name: `Pause ${ENGLISH.title}` }).click();

    await expect(page).toHaveURL(/\/start\/[0-9a-f-]{36}$/u);

    await expect(
      db.query.goals.findMany({
        columns: { status: true, title: true },
        orderBy: { createdAt: "asc" },
        where: {
          OR: [
            { id: { in: [english.id, brought.id] } },
            { RAW: (row) => jsonAt(row.details, ["onboardingId"]).eq(draft.id) },
          ],
        },
      }),
    ).resolves.toStrictEqual([
      { status: "paused", title: ENGLISH.title },
      { status: "paused", title: brought.title },
      { status: "active", title: STATISTICS.title },
    ]);

    await page.context().close();
  });
});
