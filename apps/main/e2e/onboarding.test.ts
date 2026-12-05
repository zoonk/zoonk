import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { getString } from "@zoonk/utils/json";
import { captureAnalytics } from "./analytics";
import { type Page, expect, test } from "./fixtures";
import { addOrderQuestions, mapGoalSkills } from "./onboarding-fixtures";
import { openAs } from "./study-day";

type Understanding = Parameters<typeof goalUnderstandingFixture>[0]["result"];

const GOAL_URL = /\/start\/[0-9a-f-]{36}$/u;

/** The time question asks the plan every 3 s while it's being built. */
const NEXT_CHECK_TIMEOUT_MS = 10_000;

async function storeUnderstanding(
  page: Page,
  { result, words }: { result: Understanding; words: string },
) {
  const goal = `${words} ${uniqueTag()}`;
  await goalUnderstandingFixture({ goal, result, userId: await ensureGuest(page) });
  return goal;
}

const QUANTUM: Understanding = {
  followUps: [],
  goals: [
    {
      countryDependent: false,
      kind: "learn",
      subject: "quantum physics",
      title: "Understand quantum physics",
    },
  ],
  route: "goals",
};

const ARGENTINE_SPANISH: Understanding = {
  followUps: [],
  goals: [
    {
      countryDependent: false,
      kind: "language",
      subject: "Spanish",
      targetLanguage: "es",
      targetRegion: "AR",
      title: "Spanish for Buenos Aires",
    },
  ],
  route: "goals",
};

test.describe("Onboarding from a typed goal", () => {
  test("a language goal starts with the country the learner asked for, as changed on the card", async ({
    page,
  }) => {
    const goal = await storeUnderstanding(page, {
      result: ARGENTINE_SPANISH,
      words: "learn argentine spanish before i move to buenos aires",
    });

    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { name: "Build my plan" }).click();

    await expect(page.getByRole("heading", { name: "Here's what we understood" })).toBeVisible();
    await expect(page.getByText("Spanish (Argentina)", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Edit Language" }).click();

    await expect(page.getByRole("button", { name: "Looks right" })).toBeHidden();

    await page.getByLabel("Country", { exact: true }).selectOption("ES");
    await page.getByRole("button", { exact: true, name: "Save" }).click();

    await expect(page.getByText("Spanish (Spain)", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Looks right" }).click();

    await expect(page).toHaveURL(GOAL_URL);

    await expect(prisma.goal.findFirstOrThrow({ where: { prompt: goal } })).resolves.toMatchObject({
      targetLanguage: "es",
      targetRegion: "ES",
    });
  });

  test("a visitor goes from a goal in their words to a plan", async ({ page }) => {
    const events = await captureAnalytics(page);

    const goal = await storeUnderstanding(page, {
      result: QUANTUM,
      words: "i want to understand quantum physics",
    });

    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { name: "Build my plan" }).click();

    await expect(page.getByRole("heading", { name: "Here's what we understood" })).toBeVisible();

    await page.getByRole("button", { name: "Looks right" }).click();

    await expect(page).toHaveURL(GOAL_URL);

    const created = await prisma.goal.findFirstOrThrow({ where: { prompt: goal } });

    await expect(page.getByRole("heading", { name: "What do you want from it?" })).toBeVisible();

    await page.getByRole("radio", { name: /Change careers/u }).click();
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(
      page.getByRole("heading", { name: "How much do you already know?" }),
    ).toBeVisible();

    await page.getByRole("radio", { name: /^The basics/u }).click();
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Where are you headed?" })).toBeVisible();

    await page.getByRole("textbox", { name: "The role you want" }).fill("Data analyst");
    await page.getByRole("textbox", { name: "What you do now" }).fill("Teacher");
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(
      page.getByRole("heading", { name: "Is there a date you're aiming for?" }),
    ).toBeVisible();

    // Stepping a field leaves a half-typed date, which the browser reports as no value.
    const date = page.getByLabel("Date", { exact: true });
    await date.click();
    await page.keyboard.press("ArrowUp");

    await expect
      .poll(() => date.evaluate((input: HTMLInputElement) => input.validity.badInput))
      .toBe(true);

    await page.getByRole("button", { exact: true, name: "Skip" }).click();

    await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "More" }).click();
    await page.getByRole("menuitem", { name: "Skip all" }).click();

    await expect(page.getByRole("heading", { name: "Choose your buddy" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    // No test is offered while its questions can't be asked yet: setup goes on.
    await expect(page.getByRole("heading", { name: "Building your plan" })).toBeVisible();

    await mapGoalSkills({ goalId: created.id });
    // No question writer runs here: these stand in for what it writes, questions a guess rarely passes.
    await addOrderQuestions(created.id);

    const time = page.getByRole("heading", { name: "How much time can you study each day?" });

    await expect(time).toBeVisible({ timeout: NEXT_CHECK_TIMEOUT_MS });

    // The test's questions exist now, so a refresh offers it before the time; a first lesson goes on.
    await page.reload();
    await page.getByRole("radio", { name: /First lesson/u }).click();
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(time).toBeVisible();

    await page.getByLabel("Time a day", { exact: true }).selectOption("30");
    await page.getByRole("button", { exact: true, name: "Saturday" }).click();
    await page.getByRole("switch", { name: "Different time on weekends" }).click();
    await page.getByLabel("Weekend time", { exact: true }).selectOption("60");
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();

    const saved = await prisma.goal.findUniqueOrThrow({
      include: { user: true },
      where: { id: created.id },
    });

    expect(saved.user.isAnonymous).toBe(true);

    const typed = events.find((event) => event.name === "Goal Typed");

    expect(typed?.data.submitted_at).toEqual(expect.any(Number));

    expect(events).toContainEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          attempt_id: typed?.data.attempt_id,
          onboarding_id: getString(saved.details, "onboardingId"),
          stage: "attempt_linked",
        }),
        name: "Onboarding Progressed",
      }),
    );

    await expect
      .poll(() => [
        ...new Set(
          events
            .filter((event) => event.data.stage === "question_shown")
            .map((event) => event.data.question),
        ),
      ])
      .toEqual([
        "purpose",
        "level",
        "role",
        "targetDate",
        "work",
        "buddy",
        "schedule",
        "placement",
      ]);

    expect(events).toContainEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          goal_id: created.id,
          milliseconds: expect.any(Number),
          surface: "planWait",
        }),
        name: "Generation Waited",
      }),
    );

    expect(saved.dailyMinutes).toBe(30);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: created.id } }),
    ).resolves.toMatchObject({ settings: { weekdayMinutes: [0, 30, 30, 30, 30, 30, 60] } });

    expect(saved.details).toMatchObject({
      answered: expect.arrayContaining(["purpose", "role", "targetDate", "level", "schedule"]),
      level: "basic",
      purpose: "careerChange",
      role: "Teacher",
      targetPosition: "Data analyst",
    });

    const profile = await prisma.userLearningProfile.findUniqueOrThrow({
      where: { userId: saved.userId },
    });

    expect(profile).toMatchObject({
      activeGoalId: created.id,
      buddyKind: "zu",
      memoryEnabled: true,
    });

    // Leaving before Start brings the plan back; Start ends onboarding.
    const resumePlan = page
      .getByRole("link", { exact: true, name: "See plan" })
      .and(page.locator(`a[href="/start/${created.id}"]`));

    await page.goto("/today");
    await resumePlan.click();
    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page).toHaveURL(/\/today$/u);
    await expect(resumePlan).toBeHidden();
  });
});

test("a learner who starts another goal from Today lands on it, never on the goal before it, and the next new goal starts empty", async ({
  browser,
}) => {
  const user = await createE2EUser(getBaseURL());
  const tag = uniqueTag(6);
  const previousLesson = `Atoms ${tag}`;
  const words = `i want to understand quantum physics ${tag}`;

  const [previous, { lesson }] = await Promise.all([
    goalFixture({ timezone: "UTC", title: `Learn chemistry ${tag}`, userId: user.id }),
    playableLessonFixture({ lesson: { title: previousLesson }, steps: ["check"] }),
    goalUnderstandingFixture({ goal: words, result: QUANTUM, userId: user.id }),
    prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    }),
  ]);

  await Promise.all([
    learningProfileFixture({ activeGoalId: previous.id, userId: user.id }),
    planFixture({ goalId: previous.id, items: [{ lessonId: lesson.id }] }),
  ]);

  const page = await openAs(browser, user);
  await page.goto("/today");

  await expect(page.getByRole("main").getByText(previousLesson).first()).toBeVisible();

  const switcher = page.getByRole("button", { name: /^Learn chemistry.*Switch goal$/u });
  await switcher.click();
  await page.getByRole("menuitem", { name: "New goal" }).click();

  await page.getByRole("textbox", { name: "I want to" }).fill(words);
  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.getByRole("button", { name: "Looks right" }).click();

  await expect(page).toHaveURL(GOAL_URL);

  const created = await prisma.goal.findFirstOrThrow({ where: { prompt: words } });

  await page.getByRole("radio", { name: /Change careers/u }).click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
  await page.getByRole("radio", { name: /^The basics/u }).click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
  await page.getByRole("textbox", { name: "The role you want" }).fill("Data analyst");
  await page.getByRole("textbox", { name: "What you do now" }).fill("Teacher");
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
  await page.getByRole("button", { exact: true, name: "Skip" }).click();

  await expect(page.getByRole("heading", { name: "What do you do now?" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Skip all" }).click();

  await expect(page.getByRole("heading", { name: "Building your plan" })).toBeVisible();

  await mapGoalSkills({ goalId: created.id });

  await expect(
    page.getByRole("heading", { name: "How much time can you study each day?" }),
  ).toBeVisible({ timeout: NEXT_CHECK_TIMEOUT_MS });

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect(page.getByRole("button", { name: "Adjust plan" })).toBeVisible();

  await page.evaluate((text) => {
    const showsPrevious = () =>
      [...document.querySelectorAll("main *")].some(
        (node) =>
          node.childElementCount === 0 &&
          node.textContent?.includes(text) &&
          node.checkVisibility(),
      );

    new MutationObserver(() => {
      if (showsPrevious()) {
        document.documentElement.dataset.sawPrevious = "true";
      }
    }).observe(document.body, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
  }, previousLesson);

  await page.getByRole("button", { exact: true, name: "Start" }).press("Enter");

  await expect(page).toHaveURL(/\/today$/u);

  const main = page.getByRole("main");
  const getLessons = main.getByRole("button", { name: "Get lessons" });
  const gettingReady = main.getByText("Getting today's lessons ready…");

  // The new day gets its lessons ready until the run preparing them ends, which another test's
  // outline of the same course can hold up.
  await expect(getLessons.or(gettingReady)).toBeVisible();

  const newSwitcher = page.getByRole("button", { name: /^Quantum physics.*Switch goal$/u });

  await expect(newSwitcher).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-saw-previous");

  await newSwitcher.click();
  await page.getByRole("menuitem", { name: "New goal" }).click();

  await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue("");

  await page.context().close();
});

test("a goal a link filled in doesn't fill the box again once it's made, on Back or on a new goal", async ({
  browser,
}) => {
  const user = await createE2EUser(getBaseURL());
  const words = `i want to understand quantum physics ${uniqueTag()}`;

  await Promise.all([
    goalUnderstandingFixture({ goal: words, result: QUANTUM, userId: user.id }),
    prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    }),
  ]);

  const page = await openAs(browser, user);
  await page.goto(`/start?goal=${encodeURIComponent(words)}`);

  const send = page.getByRole("button", { name: "Build my plan" });
  await send.click();
  await page.getByRole("button", { name: "Looks right" }).click();

  await expect(page).toHaveURL(GOAL_URL);

  const box = page.getByRole("textbox", { name: "I want to" });
  await page.goBack();

  await expect(page).toHaveURL(/\/start$/u);
  await expect(box).toHaveValue("");

  await page.goForward();

  await expect(page).toHaveURL(GOAL_URL);

  const switcher = page.getByRole("button", { name: /^Quantum physics.*Switch goal$/u });
  await switcher.click();
  await page.getByRole("menuitem", { name: "New goal" }).click();

  await expect(page).toHaveURL(/\/start$/u);
  await expect(box).toHaveValue("");

  await page.context().close();
});
