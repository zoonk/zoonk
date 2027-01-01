import { type Browser } from "@playwright/test";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { TEACHING_LESSON_STEPS } from "@zoonk/testing/fixtures/playable-step-contents";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { captureAnalytics } from "./analytics";
import { pressAnswerKey } from "./answer-key";
import { type Page, expect, test } from "./fixtures";
import { pressThrough, storyOnward, waitForLessonStart } from "./study-flow";

const RIGHT_TYPED = "It shows where the electron is likely to be";

function primary(page: Page, label: RegExp) {
  return page.getByRole("button", { name: label });
}

async function expectVerdict(page: Page, verdict: string) {
  await expect(page.getByRole("status").filter({ hasText: verdict })).toBeVisible();
}

async function answerHook(page: Page) {
  await expect(page.getByText("Just a guess, it doesn’t count")).toBeVisible();

  const no = page.getByRole("radio", { name: "No" });
  await no.click();
  await primary(page, /^See answer/u).click();
  await expectVerdict(page, "Good guess!");
  await primary(page, /^Continue/u).click();
}

async function readExplanation(page: Page) {
  await expect(page.getByText("A cloud, not a little ball").last()).toBeVisible();

  const next = primary(page, /^Continue/u);
  await next.click();
}

async function followWorkedExample(page: Page) {
  await expect(page.getByText("Reading the cloud").last()).toBeVisible();

  await primary(page, /^Next step/u).click();

  await expect(
    page.getByText("The darkest part sits just around the nucleus.").last(),
  ).toBeVisible();

  await primary(page, /^Next step/u).click();

  await expect(
    page.getByText("Most likely just around the nucleus, where the cloud is densest."),
  ).toBeVisible();

  await page.keyboard.press("Enter");
}

async function answerCheckWithKeys(page: Page) {
  await expect(page.getByText('What does the electron "cloud" show?').last()).toBeVisible();

  const right = page.getByRole("radio", { name: "Where the electron is most likely to be found" });
  await pressAnswerKey(page, right);

  await expect(right).toBeChecked();

  await page.keyboard.press("Enter");
  await expectVerdict(page, "Correct!");
  await page.keyboard.press("Enter");
}

async function answerTyped(page: Page) {
  await page
    .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
    .fill(RIGHT_TYPED);

  await primary(page, /^Check/u).click();
  await expectVerdict(page, "Correct!");
  await primary(page, /^Continue/u).click();
}

/** With nothing to listen to instead, the speaking screen leaves the lesson, which still finishes. */
async function leaveSpokenOut(page: Page) {
  await expect(page.getByText("The electron is a cloud").last()).toBeVisible();

  await page.getByRole("button", { name: "Screen options" }).click();
  await page.getByRole("menuitem", { name: "I can’t talk now" }).click();
}

async function createChapterGuest(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const userId = await ensureGuest(page);
  const goal = await goalFixture({ timezone: "UTC", title: "Understand atoms", userId });

  const [chapter, skill, first, second] = await Promise.all([
    libraryChapterFixture({ title: "Inside the atom" }),
    skillFixture({ name: "Atoms" }),
    playableLessonFixture({ lesson: { title: "An almost empty atom" }, steps: ["explanation"] }),
    playableLessonFixture({ lesson: { title: "Why the electron doesn't fall" }, steps: ["check"] }),
  ]);

  const lessons = [first.lesson, second.lesson];

  const [
    {
      items: [firstItem],
    },
  ] = await Promise.all([
    planFixture({
      goalId: goal.id,
      items: lessons.map((lesson) => ({
        chapterId: chapter.id,
        lessonId: lesson.id,
        skillId: skill.id,
      })),
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId }),
    ...lessons.flatMap((lesson, position) => [
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
      db
        .update(tables.lessons)
        .set({ homeChapterId: chapter.id })
        .where(eq(tables.lessons.id, lesson.id))
        .returning()
        .then(foundRow),
    ]),
  ]);

  // The click asks the separate API for readiness, which isn't running here.
  await Promise.all(
    [first, second].map(({ lesson }) =>
      page.route(`**/v1/library/lessons/${lesson.id}/generations`, (route) =>
        route.fulfill({
          body: JSON.stringify({ status: "ready" }),
          contentType: "application/json",
        }),
      ),
    ),
  );

  return {
    chapterId: chapter.id,
    context,
    first: first.lesson,
    firstItemId: firstItem?.id ?? "",
    page,
    userId,
  };
}

test.describe("Library lesson player", () => {
  test("plays every teaching screen, shows the lesson map and finishes the lesson", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const { lesson } = await playableLessonFixture({
      lesson: {
        summary: {
          ideas: [
            { label: "Organism", text: "An organism is one living thing." },
            { label: "Population", text: "A population is one species living in one place." },
          ],
          shape: "nested",
        },
      },
      steps: TEACHING_LESSON_STEPS.filter((kind) => kind !== "summary"),
    });

    const events = await captureAnalytics(page);
    const goal = await goalFixture({ userId: noProgressUser.id });
    await learningProfileFixture({ activeGoalId: goal.id, userId: noProgressUser.id });

    await page.goto(`/learn/${lesson.id}`);

    await answerHook(page);

    await expect
      .poll(() =>
        events
          .filter((event) => event.name === "Onboarding Progressed")
          .map((event) => event.data.stage),
      )
      .toEqual(["first_scene_visible", "first_answer"]);

    expect(
      events
        .filter((event) => event.name === "Onboarding Progressed")
        .every((event) => event.data.goal_id === goal.id && event.data.lesson_id === lesson.id),
    ).toBe(true);

    await readExplanation(page);
    await followWorkedExample(page);
    await answerCheckWithKeys(page);
    await answerTyped(page);
    await leaveSpokenOut(page);

    const map = page.getByRole("main").getByRole("heading", { name: "Lesson map" });

    await expect(map).toBeVisible();

    await expect(
      page.getByText("A population is one species living in one place.").last(),
    ).toBeVisible();

    await primary(page, /^Continue/u).click();

    await expect(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    await expect
      .poll(() =>
        db.query.learningEvents.findFirst({
          columns: { correctAnswers: true },
          where: { endedAt: { isNotNull: true }, userId: noProgressUser.id },
        }),
      )
      .toStrictEqual({ correctAnswers: 2 });
  });

  test("a guest who signs up from the first lesson's reminder keeps the time they picked, in Portuguese", async ({
    browser,
  }) => {
    const { context, first, page, userId } = await createChapterGuest(browser);

    try {
      await page.goto(`/pt/learn/${first.id}`);
      await primary(page, /^Continuar/u).click();

      await expect(page.getByRole("heading", { name: "Aula concluída" })).toBeVisible();

      await primary(page, /^Continuar/u).click();

      const login = page.waitForRequest(
        (request) => new URL(request.url()).pathname === "/pt/login",
      );

      await page.getByRole("main").getByRole("combobox").selectOption("06:45");

      await primary(page, /^Criar uma conta grátis/u)
        .last()
        .click();

      expect(new URL((await login).url()).searchParams.get("next")).toBe("/pt/learn");

      await expect(db.query.studyReminders.findFirst({ where: { userId } })).resolves.toMatchObject(
        { emailOn: true, locale: "pt", time: "06:45" },
      );
    } finally {
      await context.close();
    }
  });

  test("a guest's plan lesson played from its chapter, outside any session, counts for the plan and closes to the chapter", async ({
    browser,
  }) => {
    const { chapterId, context, first, firstItemId, page } = await createChapterGuest(browser);

    try {
      await page.goto(`/content/chapters/${chapterId}`);
      const lessons = page.getByRole("region", { name: "Lessons" });

      await expect(page.getByRole("img", { name: "0 of 2 lessons done" })).toBeVisible();

      const started = waitForLessonStart(page, first.id);
      await lessons.getByRole("link", { name: /^Up next An almost empty atom/u }).click();

      await expect(page).toHaveURL(new RegExp(`/learn/${first.id}$`, "u"));
      await expect(page.getByText("A cloud, not a little ball")).toBeVisible();

      await primary(page, /^Continue/u).click();
      await started;

      await expect(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

      await expect
        .poll(async () =>
          db.query.planItems
            .findFirst({ columns: { status: true }, where: { id: firstItemId } })
            .then(foundRow),
        )
        .toStrictEqual({ status: "done" });

      const back = page.getByRole("link", { name: "Back to chapter" });
      await pressThrough(page, () => storyOnward(page).click({ timeout: 1000 }), back);
      await back.click();

      await expect(page).toHaveURL(new RegExp(`/content/chapters/${chapterId}$`, "u"));
      await expect(page.getByRole("img", { name: "1 of 2 lessons done" })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("keeps a miss whose save didn't get through across a reload and saves it to the notebook", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const { lesson, steps } = await playableLessonFixture({
      steps: [
        "explanation",
        "check",
        {
          content: { text: "Denser means more likely.", title: "Reading it" },
          kind: "explanation",
        },
        "check",
      ],
    });

    const missed = steps[1]?.id ?? "";
    const notSaved = page.getByRole("button", { name: "Not saved yet" });

    await page.goto(`/learn/${lesson.id}`);
    await readExplanation(page);

    await page.route("**/api/steps/*/checks", (route) => route.abort("internetdisconnected"));
    await page.getByRole("radio", { name: "The electron's exact path" }).click();
    await primary(page, /^Check/u).click();
    await expectVerdict(page, "Not quite");

    await expect(notSaved).toBeVisible();

    await page.unroute("**/api/steps/*/checks");
    await page.reload();

    await expect(page.getByText("Reading it").last()).toBeVisible();

    expect(
      await db.$count(
        tables.attempts,
        matching.attempts({ stepId: missed, userId: noProgressUser.id }),
      ),
    ).toBe(0);

    await primary(page, /^Continue/u).click();

    await expect(notSaved).toBeHidden();

    await expect
      .poll(() =>
        db.query.attempts.findMany({
          columns: { isCorrect: true },
          where: { stepId: missed, userId: noProgressUser.id },
        }),
      )
      .toStrictEqual([{ isCorrect: false }]);

    await expect
      .poll(() =>
        db.$count(
          tables.mistakes,
          matching.mistakes({ stepId: missed, userId: noProgressUser.id }),
        ),
      )
      .toBe(1);
  });

  test("shows a question answered before a reload as answered on the way back, and counts it once", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const { lesson, steps } = await playableLessonFixture({
      steps: [
        "explanation",
        "check",
        {
          content: { text: "Denser means more likely.", title: "Reading it" },
          kind: "explanation",
        },
        "check",
      ],
    });

    const answered = steps[1]?.id ?? "";

    const attempts = () =>
      db.$count(
        tables.attempts,
        matching.attempts({ stepId: answered, userId: noProgressUser.id }),
      );

    const rightOption = page.getByRole("radio", {
      name: "Where the electron is most likely to be found",
    });

    await page.goto(`/learn/${lesson.id}`);
    await readExplanation(page);
    await rightOption.click();
    await primary(page, /^Check/u).click();
    await expectVerdict(page, "Correct!");

    await expect.poll(attempts).toBe(1);

    await page.reload();

    await expect(page.getByText("Reading it").last()).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect(rightOption).toBeChecked();

    await expectVerdict(page, "Correct!");
    await primary(page, /^Continue/u).click();

    await expect(page.getByText("Reading it").last()).toBeVisible();

    await primary(page, /^Continue/u).click();
    await rightOption.click();
    await primary(page, /^Check/u).click();
    await expectVerdict(page, "Correct!");
    await primary(page, /^Continue/u).click();

    await expect(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    await expect
      .poll(() =>
        db.query.learningEvents.findFirst({
          columns: { correctAnswers: true },
          where: { endedAt: { isNotNull: true }, userId: noProgressUser.id },
        }),
      )
      .toStrictEqual({ correctAnswers: 2 });

    expect(await attempts()).toBe(1);
  });

  test("keeps a signed-in learner and the lesson on screen when the session check fails, and starts it on Continue", async ({
    userWithoutProgress: page,
  }) => {
    const { lesson } = await playableLessonFixture({ steps: ["explanation", "check"] });

    const sessionCookie = async () => {
      const cookies = await page.context().cookies();
      return cookies.find((cookie) => cookie.name.includes("session_token"))?.value;
    };

    const signedIn = await sessionCookie();

    expect(signedIn).toBeTruthy();

    const guestSignIns: string[] = [];

    page.on("request", (request) => {
      if (request.url().includes("/sign-in/anonymous")) {
        guestSignIns.push(request.url());
      }
    });

    await page.route("**/api/auth/get-session**", (route) =>
      route.fulfill({ body: "{}", contentType: "application/json", status: 429 }),
    );

    await page.goto(`/learn/${lesson.id}`);

    const explanation = page.getByText("A cloud, not a little ball");
    await expectHydrated(primary(page, /^Continue/u));
    const checked = page.waitForResponse("**/api/auth/get-session**");
    await explanation.click();
    await checked;

    await expect(explanation).toBeVisible();
    expect(guestSignIns).toStrictEqual([]);

    await page.unroute("**/api/auth/get-session**");
    const started = page.waitForResponse(`**/api/library/lessons/${lesson.id}/starts`);
    await primary(page, /^Continue/u).click();

    expect((await started).ok()).toBe(true);

    expect(guestSignIns).toStrictEqual([]);
    await expect.poll(sessionCookie).toBe(signedIn);
  });
});
