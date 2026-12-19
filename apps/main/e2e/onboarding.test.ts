import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { getString } from "@zoonk/utils/json";
import { captureAnalytics } from "./analytics";
import { pressArrived } from "./arrived-action";
import { type Page, expect, test } from "./fixtures";
import {
  addOrderQuestions,
  mapGoalSkills,
  personalizeGoal,
  planReveal,
  reachGoalOverview,
  reachProfileQuestion,
} from "./onboarding-fixtures";
import { openAs } from "./study-flow";

type Understanding = Parameters<typeof goalUnderstandingFixture>[0]["result"];

const GOAL_URL = /\/start\/[0-9a-f-]{36}(?:\?tailor=true)?$/u;

/** The last screen asks the plan every 3 s while it's being built. */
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
      subjectIsDiscipline: true,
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
      subjectIsDiscipline: false,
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
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await reachGoalOverview(page);

    await expect(page.getByRole("heading", { name: "Spanish" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Edit" }).click();

    await expect(page.getByText("Spanish (Argentina)", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Edit Language" }).click();

    await expect(page.getByRole("button", { exact: true, name: "Done" })).toBeHidden();

    await page.getByLabel("Country", { exact: true }).selectOption("ES");
    await page.getByRole("button", { exact: true, name: "Save" }).click();

    const language = page.getByRole("listitem").getByText("Spanish (Spain)", { exact: true });

    await expect(language).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);

    await expect(prisma.goal.findFirstOrThrow({ where: { prompt: goal } })).resolves.toMatchObject({
      targetLanguage: "es",
      targetRegion: "ES",
    });

    const first = page.url();
    await page.goBack();
    await page.getByRole("button", { exact: true, name: "Edit" }).click();
    await page.getByRole("textbox", { name: "What you wrote" }).press("Enter");

    await expect(language).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await page.getByRole("button", { name: "Back to What do you want to learn?" }).click();
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await page.getByRole("button", { exact: true, name: "Edit" }).click();

    await expect(language).toBeVisible();

    await page.getByRole("button", { name: "Edit Language" }).click();
    await page.getByLabel("Country", { exact: true }).selectOption("AR");
    await page.getByRole("button", { exact: true, name: "Save" }).click();

    await expect(page.getByText("No more new goals today without an account.")).toBeVisible();
    await expect(language).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(first);

    await expect(prisma.goal.findFirstOrThrow({ where: { prompt: goal } })).resolves.toMatchObject({
      status: "active",
      targetRegion: "ES",
    });
  });

  test("browser Back reopens the card and a pencil correction replaces the original setup", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = `learn Spanish in Argentina ${uniqueTag()}`;

    await goalUnderstandingFixture({ goal, result: ARGENTINE_SPANISH, userId: noProgressUser.id });
    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);

    const original = page.url();

    // The menu's "New goal" link loads the empty goal box that Back must not show. The sidebar's
    // link may have loaded it while the learner had no goal; a reload clears what the router holds.
    await page.reload();

    const emptyStart = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/start" &&
        response.request().headers()["next-router-prefetch"] === "2",
    );

    await page.getByRole("button", { name: /Switch goal/u }).click();
    const loaded = await emptyStart;
    await loaded.finished();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("menuitem", { name: "New goal" })).toBeHidden();

    await page.goBack();
    await page.getByRole("button", { exact: true, name: "Edit" }).click();
    await page.getByRole("button", { name: "Edit Language" }).click();
    await page.getByLabel("Country", { exact: true }).selectOption("ES");
    await page.getByRole("button", { exact: true, name: "Save" }).click();

    await expect(
      page.getByRole("listitem").getByText("Spanish (Spain)", { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);
    await expect(page).not.toHaveURL(original);

    const goals = await prisma.goal.findMany({
      select: { status: true, targetRegion: true },
      where: { userId: noProgressUser.id },
    });

    expect(goals).toHaveLength(2);
    expect(goals).toContainEqual({ status: "archived", targetRegion: "AR" });
    expect(goals).toContainEqual({ status: "active", targetRegion: "ES" });
  });

  test("Back through other sections reopens a card the learner hadn’t confirmed", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = `learn Spanish in Argentina ${uniqueTag()}`;

    await goalUnderstandingFixture({ goal, result: ARGENTINE_SPANISH, userId: noProgressUser.id });
    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await reachGoalOverview(page);

    await page.getByRole("link", { exact: true, name: "Plan" }).click();

    await expect(page).toHaveURL(/\/plan$/u);

    await page.getByRole("link", { exact: true, name: "Level" }).click();

    await expect(page).toHaveURL(/\/level$/u);

    await page.getByRole("button", { name: /User menu/u }).click();
    await page.getByRole("menuitem", { name: "Settings" }).click();

    await expect(page).toHaveURL(/\/settings$/u);

    await page.goBack();

    await expect(page).toHaveURL(/\/level$/u);

    await page.goBack();

    await expect(page).toHaveURL(/\/plan$/u);

    await page.goBack();

    await expect(page.getByRole("heading", { name: "Spanish" })).toBeVisible();

    await reachGoalOverview(page);
  });

  test("a signed-in learner at the daily goal limit can still resume the confirmed setup", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = `learn Spanish in Argentina ${uniqueTag()}`;
    const userId = noProgressUser.id;
    await goalUnderstandingFixture({ goal, result: ARGENTINE_SPANISH, userId });
    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);

    const original = page.url();
    await usageRecordsFixture({ count: 2, createdAt: new Date(), kind: "goal", userId });
    await page.goBack();
    await page.getByRole("button", { exact: true, name: "Edit" }).click();
    const words = page.getByRole("textbox", { name: "What you wrote" });
    await words.fill(`study physics ${uniqueTag()}`);
    await words.press("Enter");

    await expect(page.getByText(/No more new goals today/u)).toBeVisible();
    await expect(page.getByText(/Without an account/u)).toHaveCount(0);

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(original);
  });

  test("a lost reply to a confirmed rewrite cannot reopen the archived setup", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = `learn Spanish in Argentina ${uniqueTag()}`;
    const correction = `understand quantum physics ${uniqueTag()}`;
    const userId = noProgressUser.id;
    await goalUnderstandingFixture({ goal, result: ARGENTINE_SPANISH, userId });
    await goalUnderstandingFixture({ goal: correction, result: QUANTUM, userId });
    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);

    const original = page.url();
    await page.goBack();

    await page.route("**/*", async (route) => {
      const request = route.request();

      if (request.headers()["next-action"] && request.postData()?.includes('"replacing"')) {
        await route.fetch();
        await route.abort();
        return;
      }

      await route.continue();
    });

    await page.getByRole("button", { exact: true, name: "Edit" }).click();
    const words = page.getByRole("textbox", { name: "What you wrote" });
    await words.fill(correction);
    await words.press("Enter");

    await expect(page.getByText(/We couldn’t read your goal/u)).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);
    await expect(page).not.toHaveURL(original);

    await expect(
      prisma.goal.findFirstOrThrow({ where: { status: "active", userId } }),
    ).resolves.toMatchObject({ prompt: goal });
  });

  test("rewriting a confirmed card after reload replaces the goal the learner came from", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = `learn Spanish in Argentina ${uniqueTag()}`;
    const correction = `understand quantum physics ${uniqueTag()}`;
    const userId = noProgressUser.id;
    await goalUnderstandingFixture({ goal, result: ARGENTINE_SPANISH, userId });
    await goalUnderstandingFixture({ goal: correction, result: QUANTUM, userId });
    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await personalizeGoal(page);
    await page.getByRole("button", { name: "Back to Spanish" }).click();

    await expect(page.getByRole("button", { exact: true, name: "Edit" })).toBeVisible();

    await page.reload();
    await page.getByRole("button", { exact: true, name: "Edit" }).click();
    const words = page.getByRole("textbox", { name: "What you wrote" });
    await words.fill(correction);
    await words.press("Enter");

    await expect(page.getByRole("heading", { level: 1, name: "Quantum physics" })).toBeVisible();

    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);

    await expect(
      prisma.goal.findMany({ select: { prompt: true }, where: { status: "active", userId } }),
    ).resolves.toEqual([{ prompt: correction }]);
  });

  test("Back to the confirmed card saves answers queued behind a slow write", async ({ page }) => {
    const goal = await storeUnderstanding(page, {
      result: QUANTUM,
      words: "understand quantum physics",
    });

    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(GOAL_URL);

    const { id } = await prisma.goal.findFirstOrThrow({ where: { prompt: goal } });
    const proceed = page.getByRole("button", { exact: true, name: "Continue" });
    await page.getByRole("radio", { name: /^The basics/u }).click();
    await proceed.click();
    await page.getByRole("radio", { name: /Change careers/u }).click();
    await proceed.click();
    const role = page.getByRole("textbox", { name: "The role you want" });

    await expect(role).toBeVisible();

    const saving = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();

    await page.route(`**/v1/goals/${id}/onboarding/answers*`, async (route) => {
      saving.resolve(null);
      await release.promise;
      await route.continue();
    });

    await role.fill("Data analyst");
    await proceed.click();
    await saving.promise;

    await reachProfileQuestion(page, "Do you work or study?");

    // Queued behind the role's write, which is still on its way.
    await page.getByRole("button", { exact: true, name: "Skip" }).press("Enter");

    await expect(page.getByRole("heading", { name: "What have you studied?" })).toBeVisible();

    await page.getByRole("button", { name: "Back to Do you work or study?" }).click();
    await page.getByRole("button", { name: "Back to Change careers" }).click();
    await page.getByRole("button", { name: "Back to What you want from it" }).click();
    await page.getByRole("button", { name: "Back to Your level" }).click();
    const back = page.getByRole("button", { name: "Back to Quantum physics" });
    await back.click();

    await expect(back).toBeDisabled();

    release.resolve(null);

    await reachGoalOverview(page);

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id } });

    expect(saved.details).toMatchObject({ targetPosition: "Data analyst" });

    await expect(
      prisma.profileAnswer.findMany({
        select: { outcome: true, question: true },
        where: { userId: saved.userId },
      }),
    ).resolves.toStrictEqual([{ outcome: "declined", question: "work" }]);
  });

  test("a visitor goes from a goal in their words to a plan", async ({ page }) => {
    const events = await captureAnalytics(page);

    const goal = await storeUnderstanding(page, {
      result: QUANTUM,
      words: "i want to understand quantum physics",
    });

    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(goal);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    const noodle = page.getByRole("radio", { name: /^Noodle/u });
    const name = page.getByRole("textbox", { exact: true, name: "Name" });

    await noodle.click();
    await name.fill("Pip");

    await page.route("**/v1/me/learning-profile", (route) => route.fulfill({ status: 503 }), {
      times: 1,
    });

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    const retry = page.getByRole("button", { name: "Try again" });

    await expect(retry).toBeVisible();
    await expect(noodle).toBeChecked();
    await expect(name).toHaveValue("Pip");

    await retry.click();
    await page.getByRole("button", { exact: true, name: "Personalize" }).click();

    await expect(page).toHaveURL(GOAL_URL);

    const created = await prisma.goal.findFirstOrThrow({ where: { prompt: goal } });

    await expect(
      page.getByRole("heading", { name: "How much do you already know?" }),
    ).toBeVisible();

    await page.getByRole("radio", { name: /^The basics/u }).click();
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "What do you want from it?" })).toBeVisible();

    // A career change adds the role question once its answer is saved, at the next move after that.
    const purposeSaved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === `/v1/goals/${created.id}/onboarding/answers`,
    );

    await page.getByRole("radio", { name: /Change careers/u }).click();
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await purposeSaved;

    await expect(page.getByRole("heading", { name: "Change careers" })).toBeVisible();

    await page.getByRole("textbox", { name: "The role you want" }).fill("Data analyst");
    await page.getByRole("textbox", { name: "What you do now" }).fill("Teacher");
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await reachProfileQuestion(page, "Do you work or study?");

    await page.getByRole("button", { exact: true, name: "More" }).click();
    await page.getByRole("menuitem", { name: "Skip all" }).click();

    // No test is offered while its questions can't be asked yet: setup goes on.
    await expect(page.getByText("Writing lesson 1")).toBeVisible();

    await mapGoalSkills({ goalId: created.id });
    // No question writer runs here: these stand in for what it writes, questions a guess rarely passes.
    await addOrderQuestions(created.id);

    await pressArrived(page.getByRole("button", { exact: true, name: "See plan" }), {
      timeout: NEXT_CHECK_TIMEOUT_MS,
    });

    await expect(planReveal(page)).toBeVisible();

    // See plan counts the plan seen: the onboarding's last press.
    await expect
      .poll(async () => {
        const saved = await prisma.goal.findUniqueOrThrow({ where: { id: created.id } });
        return saved.planRevealedAt;
      })
      .not.toBeNull();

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
      .toEqual(["level", "purpose", "role", "work"]);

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

    expect(saved.details).toMatchObject({
      answered: expect.arrayContaining(["purpose", "role", "level"]),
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
      buddyKind: "noodle",
      buddyName: "Pip",
      memoryEnabled: true,
    });

    // Its plan was seen, so Today opens on the plan's day, not on its reveal again.
    await page.goto("/today");

    await expect(page).toHaveURL(/\/today$/u);
    await expect(planReveal(page)).toBeHidden();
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
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
  await personalizeGoal(page);

  await expect(page).toHaveURL(GOAL_URL);

  const created = await prisma.goal.findFirstOrThrow({ where: { prompt: words } });

  // A career change adds the role question once its answer is saved, at the next move after that.
  const purposeSaved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/v1/goals/${created.id}/onboarding/answers`,
  );

  await page.getByRole("radio", { name: /^The basics/u }).click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
  await page.getByRole("radio", { name: /Change careers/u }).click();
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
  await purposeSaved;
  await page.getByRole("textbox", { name: "The role you want" }).fill("Data analyst");
  await page.getByRole("textbox", { name: "What you do now" }).fill("Teacher");
  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await reachProfileQuestion(page, "Do you work or study?");

  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Skip all" }).click();

  await expect(page.getByText("Writing lesson 1")).toBeVisible();

  await mapGoalSkills({ goalId: created.id });

  await pressArrived(page.getByRole("button", { exact: true, name: "See plan" }), {
    timeout: NEXT_CHECK_TIMEOUT_MS,
  });

  await expect(planReveal(page)).toBeVisible();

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

  await page.getByRole("button", { exact: true, name: "Continue" }).press("Enter");

  await expect(page).toHaveURL(/\/today$/u);

  const newSwitcher = page.getByRole("button", { name: /^Quantum physics.*Switch goal$/u });

  await expect(newSwitcher).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-saw-previous");

  await newSwitcher.click();
  await page.getByRole("menuitem", { name: "New goal" }).click();

  await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue("");

  await page.context().close();
});

test("a first goal opens on its overview, from the server's page on, for a learner who picked a buddy before", async ({
  browser,
}) => {
  const user = await createE2EUser(getBaseURL());
  const prompt = `pass my biology exam ${uniqueTag()}`;

  const [draft] = await Promise.all([
    prisma.onboardingDraft.create({
      data: { language: "en", prompt, status: "understood", timeZone: "UTC", userId: user.id },
    }),
    learningProfileFixture({ buddyKind: "noodle", userId: user.id }),
  ]);

  await prisma.onboardingDraft.update({
    data: {
      understanding: {
        goals: [
          {
            draft: {
              details: { examSubjects: ["Biology"], onboardingId: draft.id, subject: "cells" },
              displayName: "Cell biology",
              kind: "exam",
              language: "en",
              prompt,
              title: "Pass the cell biology exam",
            },
            examDates: [],
            subjectIsDiscipline: false,
          },
        ],
        status: "goals",
      },
    },
    where: { id: draft.id },
  });

  const page = await openAs(browser, user);
  const release = await holdScripts(page);

  await page.goto(`/start?draft=${draft.id}`, { waitUntil: "domcontentloaded" });

  const edit = page.getByRole("button", { exact: true, name: "Edit" });

  await expect(edit).toBeVisible();

  await release();
  await expectHydrated(edit);

  await expect(page.getByRole("heading", { name: "Choose your buddy" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Your first mission" })).toBeVisible();
});
