import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EPersona } from "@zoonk/e2e/fixtures/personas";
import { isJsonObject } from "@zoonk/utils/json";
import { type Page, expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { openAs } from "./study-flow";

async function openEditor(page: Page) {
  await page.goto("/plan");

  await page.getByRole("button", { name: "Adjust plan" }).click();

  return page.getByRole("dialog", { name: "Adjust plan" });
}

async function lessonOrder(goalId: string) {
  const items = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    select: { lessonId: true, skillId: true },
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
  const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
  return isJsonObject(plan.settings) ? (plan.settings.focusAreas ?? []) : null;
}

test.describe("Journey", () => {
  test("a plan built while setup is unfinished waits behind Continue setup", async ({
    browser,
  }) => {
    const user = await createE2EPersona(getBaseURL(), { persona: "hugeGoal" });

    await prisma.goal.update({ data: { planRevealedAt: null }, where: { id: user.goalId } });

    const page = await openAs(browser, user);
    await page.goto("/plan");

    await expect(page.getByRole("link", { name: "Continue setup" })).toHaveAttribute(
      "href",
      new RegExp(`/start/${user.goalId}$`, "u"),
    );

    await expect(page.getByRole("button", { name: "Adjust plan" })).toHaveCount(0);
  });

  test("a saved tool choice can be undone from Adjust plan", async ({ browser }) => {
    const user = await createE2EPersona(getBaseURL(), { persona: "hugeGoal" });
    const page = await openAs(browser, user);
    const editor = await openEditor(page);
    const laterTools = editor.getByText(/^\d+ more tools later/u);
    await laterTools.click();
    const calculator = editor.getByRole("button", { name: /^Graphing calculator/u });
    const before = await calculator.innerText();

    await calculator.click();
    const dialog = page.getByRole("dialog", { name: /Graphing calculator/u });
    await dialog.getByRole("radio", { name: /I have it/u }).click();
    await dialog.getByRole("button", { name: "Save" }).click();

    const undo = editor.getByRole("button", { name: "Undo" });

    await expect(undo).toHaveAccessibleDescription(/Graphing calculator/u);
    await expect(calculator).toContainText("You have it");

    await undo.click();

    await expect(undo).toHaveCount(0);

    await openEditor(page);
    await laterTools.click();

    await expect(calculator).toHaveText(before, { useInnerText: true });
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
        prisma.plan.findUniqueOrThrow({ where: { goalId: user.goalId } }),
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
