import { and, prisma } from "@zoonk/db";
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
  const items = await prisma.orm.public.PlanItem.where((row) =>
    and(
      row.kind.eq("lesson"),
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    ),
  )
    .orderBy((row) => row.position.asc())
    .select("lessonId", "skillId")
    .all();

  return items;
}

async function openFocus(page: Page) {
  const editor = await openEditor(page);
  await editor.getByRole("button", { name: /^Where to focus/u }).click();
  return page.getByRole("dialog", { name: "Where to focus" });
}

async function loadFocusAreas(goalId: string): Promise<unknown> {
  const plan = await prisma.orm.public.Plan.where({ goalId }).firstOrThrow();
  return isJsonObject(plan.settings) ? (plan.settings.focusAreas ?? []) : null;
}

test.describe("Journey", () => {
  test("a ready plan nobody started yet starts from Plan", async ({ browser }) => {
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
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ planRevealedAt: expect.any(Date) });
  });

  test("practice taken out of the plan and weekly mocks stay as the learner set them", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
      const editor = await openEditor(page);

      await editor.getByRole("combobox", { exact: true, name: "Practice" }).selectOption("Off");

      await expect(editor.getByText("No practice after your lessons.")).toBeVisible();

      await editor.getByRole("combobox", { name: "Mock exams" }).selectOption("Weekly");

      await expect(editor.getByText("A mock exam every week.")).toBeVisible();

      await openEditor(page);

      await expect(editor.getByRole("combobox", { exact: true, name: "Practice" })).toHaveValue(
        "off",
      );

      await expect(editor.getByRole("combobox", { name: "Mock exams" })).toHaveValue("weekly");

      await expect(
        prisma.orm.public.Plan.where({ goalId: user.goalId }).firstOrThrow(),
      ).resolves.toMatchObject({
        settings: { mocks: { cadence: "weekly" }, practice: { amount: "off" } },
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
      await otherFocus.getByRole("checkbox", { name: "Redação" }).check();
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
