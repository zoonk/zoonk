import { prisma } from "@zoonk/db";
import { type Page, expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { REPLAN_TIMEOUT_MS } from "./plan-timeouts";

async function openEditor(page: Page) {
  await page.goto("/plan");

  await expect(page.locator('[data-slot="journey"]')).toBeVisible();

  await page.getByRole("button", { name: "Adjust plan" }).click();

  return page.getByRole("dialog", { name: "Adjust plan" });
}

async function loadPath(goalId: string): Promise<string[]> {
  const items = await prisma.planItem.findMany({
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { kind: true, lessonId: true, skillId: true, status: true },
    where: { plan: { goalId } },
  });

  return items.map((item) => `${item.kind}:${item.lessonId ?? item.skillId}:${item.status}`);
}

test.describe("Journey", () => {
  test("puts the subject the learner picks first, and Undo gives the path back as it was", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
      const editor = await openEditor(page);
      const before = await loadPath(user.goalId);
      const focusRow = editor.getByRole("button", { name: /^Where to focus/u });

      await focusRow.click();
      const focus = page.getByRole("dialog", { name: "Where to focus" });

      await focus.getByRole("checkbox", { checked: false }).last().click();
      await focus.getByRole("button", { name: "Save" }).click();

      const undo = focus.getByRole("button", { name: "Undo" });

      await expect(undo).toBeVisible({ timeout: REPLAN_TIMEOUT_MS });
      await expect.poll(() => loadPath(user.goalId)).not.toStrictEqual(before);

      await undo.click();

      await expect(undo).toHaveCount(0, { timeout: REPLAN_TIMEOUT_MS });
      await expect.poll(() => loadPath(user.goalId)).toStrictEqual(before);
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
        page.getByRole("alert").filter({ hasText: "That didn't save. Try again." }),
      ).toBeVisible();

      await expect(keepStudying).not.toBeChecked();
    });
  });
});
