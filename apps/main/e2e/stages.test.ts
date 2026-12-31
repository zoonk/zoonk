import { db, foundRow, matching, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { isJsonObject } from "@zoonk/utils/json";
import { type Page, expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { ANSWERED } from "./onboarding-fixtures";
import { openAs } from "./study-flow";
import { createStudySet } from "./study-set";

async function openEditor(page: Page) {
  await page.goto("/plan");

  await page.getByRole("button", { name: "Adjust plan" }).click();

  return page.getByRole("dialog", { name: "Adjust plan" });
}

async function lessonOrder(goalId: string) {
  const items = await db.query.planItems.findMany({
    columns: { lessonId: true, skillId: true },
    orderBy: { position: "asc" },
    where: { kind: "lesson", plan: { goalId } },
  });

  return items;
}

async function openFocus(page: Page) {
  const editor = await openEditor(page);
  await editor.getByRole("button", { name: /^Where to focus/u }).click();
  return page.getByRole("dialog", { name: "Where to focus" });
}

async function loadFocusAreas(goalId: string): Promise<unknown> {
  const plan = foundRow(await db.query.plans.findFirst({ where: { goalId } }));
  return isJsonObject(plan.settings) ? (plan.settings.focusAreas ?? []) : null;
}

test.describe("All stages", () => {
  test("a ready plan nobody started yet starts from here", async ({ browser }) => {
    const { goal, lesson, user } = await createStudySet({
      goal: { details: { answered: [...ANSWERED, "placement"] }, planRevealedAt: null },
    });

    const page = await openAs(browser, user);
    await page.goto("/plan");

    await expect(page.getByRole("heading", { name: "Your plan is ready" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Adjust plan" })).toHaveCount(0);

    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page).toHaveURL((url) => url.pathname === `/learn/${lesson.id}`);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ planRevealedAt: expect.any(Date) });
  });

  test("the review taken out of the plan and weekly mocks stay as the learner set them", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
      const editor = await openEditor(page);

      await editor.getByRole("combobox", { exact: true, name: "Review" }).selectOption("Off");

      await expect(editor.getByText("Your daily review is paused.")).toBeVisible();

      await editor.getByRole("combobox", { name: "Mock exams" }).selectOption("Weekly");

      await expect(editor.getByText("A mock exam every week.")).toBeVisible();

      await openEditor(page);

      await expect(editor.getByRole("combobox", { exact: true, name: "Review" })).toHaveValue(
        "off",
      );

      await expect(editor.getByRole("combobox", { name: "Mock exams" })).toHaveValue("weekly");

      await expect(
        db.query.plans.findFirst({ where: { goalId: user.goalId } }).then(foundRow),
      ).resolves.toMatchObject({
        settings: { mocks: { cadence: "weekly" }, review: { off: true } },
      });
    });
  });

  test("the subject the learner picks comes first, and Undo takes it back", async ({ browser }) => {
    await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
      const [before, path] = await Promise.all([
        loadFocusAreas(user.goalId),
        lessonOrder(user.goalId),
      ]);

      const editor = await openEditor(page);
      const focusRow = editor.getByRole("button", { name: /^Where to focus/u });
      const rowBefore = await focusRow.innerText();

      await focusRow.click();

      const focus = page.getByRole("dialog", { name: "Where to focus" });
      await focus.getByRole("checkbox", { checked: false }).last().click();
      await focus.getByRole("button", { name: "Save" }).click();

      const undo = focus.getByRole("button", { name: "Undo" });

      await expect(undo).toBeVisible();
      await expect.poll(() => loadFocusAreas(user.goalId)).not.toStrictEqual(before);
      await expect.poll(() => lessonOrder(user.goalId)).not.toStrictEqual(path);

      await undo.click();

      await expect(undo).toHaveCount(0);
      await expect.poll(() => loadFocusAreas(user.goalId)).toStrictEqual(before);
      await expect.poll(() => lessonOrder(user.goalId)).toStrictEqual(path);

      await page.reload();
      await page.getByRole("button", { name: "Adjust plan" }).click();

      await expect(focusRow).toHaveText(rowBefore, { useInnerText: true });
    });
  });

  test("a switch shows the tap at once, and what's saved again when the change doesn't save", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "exam" }, async ({ page }) => {
      const held = Promise.withResolvers<null>();

      await page.route(
        (url) => url.pathname === "/plan",
        async (route) => {
          if (!route.request().postData()?.includes('"setFullCourse"')) {
            await route.fallback();
            return;
          }

          await held.promise;
          await route.abort();
        },
      );

      const editor = await openEditor(page);
      const keepStudying = editor.getByRole("switch", { name: "Keep studying after the exam" });

      await expect(keepStudying).not.toBeChecked();

      await keepStudying.click();

      await expect(keepStudying).toBeChecked();

      held.resolve(null);

      await expect(
        page.getByRole("alert").filter({ hasText: "That didn’t save. Try again." }),
      ).toBeVisible();

      await expect(keepStudying).not.toBeChecked();
    });
  });
});

test("Undo explains why an earlier change cannot be undone after another device changes the plan", async ({
  browser,
}) => {
  await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
    const focus = await openFocus(page);
    await focus.getByRole("checkbox", { name: "Estratégia de prova" }).check();
    await focus.getByRole("button", { exact: true, name: "Save" }).click();

    const undo = focus.getByRole("button", { name: "Undo" });

    await expect(undo).toBeVisible();

    const beforeOtherChange = await lessonOrder(user.goalId);
    const other = await openAs(browser, user);

    try {
      const otherFocus = await openFocus(other);
      await otherFocus.getByRole("checkbox", { name: "Matemática" }).check();
      await otherFocus.getByRole("button", { exact: true, name: "Save" }).click();

      await expect(otherFocus.getByRole("button", { name: "Undo" })).toBeVisible();

      const changed = await lessonOrder(user.goalId);

      expect(changed).not.toStrictEqual(beforeOtherChange);

      await undo.click();

      await expect(
        focus.getByText(
          "Your plan changed after this, so it can’t be undone. Adjust it again instead.",
        ),
      ).toBeVisible();

      await expect(undo).toBeHidden();
      await expect(lessonOrder(user.goalId)).resolves.toStrictEqual(changed);
    } finally {
      await other.context().close();
    }
  });
});

test("a long plan opens at the learner's stage, and going back keeps the list where they left it", async ({
  browser,
}) => {
  const user = await createE2EUser(getBaseURL());

  const [goal, lessons] = await Promise.all([
    goalFixture({ timezone: "UTC", title: "Learn chemistry", userId: user.id }),
    Promise.all(
      Array.from({ length: 40 }, async (_, index) => {
        const chapter = await libraryChapterFixture({ title: `Reaction ${index + 1}` });
        const lesson = await libraryLessonFixture({ homeChapterId: chapter.id });
        return { chapterId: chapter.id, lessonId: lesson.id };
      }),
    ),
  ]);

  await Promise.all([
    planFixture({
      goalId: goal.id,
      items: lessons.map((lesson, index) => ({
        ...lesson,
        stageId: index + 1,
        status: index < 30 ? "done" : "todo",
      })),
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  await db
    .update(tables.planItems)
    .set({ status: "done" })
    .where(matching.planItems({ kind: "boss", plan: { goalId: goal.id }, stageId: { lte: 30 } }));

  const page = await openAs(browser, user);
  await page.goto("/plan");

  const stages = page.getByRole("list", { name: "Stages" });
  const current = stages.locator('[aria-current="step"]');

  await expect(current).toBeInViewport();

  await expect(
    stages.getByRole("link", { name: "Stage 1, Reaction 1 , done" }),
  ).not.toBeInViewport();

  const notebook = page.getByRole("link", { exact: true, name: "Mistakes notebook" });
  await expectHydrated(notebook);
  await page.evaluate(() => globalThis.scrollTo({ behavior: "instant", top: 0 }));
  await notebook.click();

  await expect(page.getByRole("heading", { level: 1, name: "Mistakes notebook" })).toBeVisible();

  await page.goBack();

  await expect(stages.getByRole("link", { name: "Stage 1, Reaction 1 , done" })).toBeInViewport();

  await page.context().close();
});
