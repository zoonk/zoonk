import { db, foundRow } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { type Page, expect, test } from "./fixtures";
import { LONG_NOTES, LONG_NOTES_TITLE, pasteInto } from "./paste";

/** A free account's quick explanations in a day. */
const DAILY_EXPLANATIONS = 5;

async function ask(page: Page, question: string) {
  const box = page.getByRole("textbox", { exact: true, name: "Explain" });

  await page.goto("/features/short-lessons");
  await expectHydrated(box);
  await box.fill(question);
  await page.getByRole("button", { name: "Explain it" }).click();
}

function readGoal(page: Page) {
  const goalId = new URL(page.url()).pathname.split("/").at(-1) ?? "";

  return db.query.goals
    .findFirst({
      columns: { details: true, kind: true, prompt: true, title: true },
      where: { id: goalId },
    })
    .then(foundRow);
}

test.describe("Ask a question", () => {
  test("a visitor's notes with no question are explained as a page of their own", async ({
    page,
  }) => {
    const box = page.getByRole("textbox", { exact: true, name: "Explain" });

    await page.goto("/features/short-lessons");
    await pasteInto(box, LONG_NOTES);

    await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);

    await page.getByRole("button", { name: "Explain it" }).click();

    await expect(page).toHaveURL(/\/explain\/[0-9a-f-]{36}$/u);

    const goalId = new URL(page.url()).pathname.split("/").at(-1) ?? "";

    await expect(
      db.query.goals.findFirst({
        columns: { kind: true },
        where: { id: goalId },
        with: { goalSources: { columns: { goalId: true } } },
      }),
    ).resolves.toEqual({ goalSources: [{ goalId }], kind: "explain" });
  });

  test("a subject typed alone is explained, not turned into a study plan", async ({ page }) => {
    const question = `astronomy ${uniqueTag()}`;

    await ask(page, question);

    await expect(page).toHaveURL(/\/explain\/[0-9a-f-]{36}$/u);

    await expect(readGoal(page)).resolves.toMatchObject({
      details: { question },
      kind: "explain",
      prompt: question,
      title: question,
    });
  });

  test("a question longer than a title is explained whole under a short title", async ({
    page,
  }) => {
    const question = `Why does ${"the light from a distant star ".repeat(20)}look red? ${uniqueTag()}`;

    await ask(page, question);

    await expect(page).toHaveURL(/\/explain\/[0-9a-f-]{36}$/u);

    const goal = await readGoal(page);

    expect(goal).toMatchObject({ details: { question }, kind: "explain", prompt: question });
    expect(goal.title.length).toBeLessThanOrEqual(121);
    expect(goal.title).toMatch(/^Why does the light from a distant star .*…$/u);
  });

  test("a signed-in learner at their daily limit is told so, not asked to create an account", async ({
    browser,
  }) => {
    const user = await createE2EUser(getBaseURL());
    await usageRecordsFixture({ count: DAILY_EXPLANATIONS, kind: "explanation", userId: user.id });

    const context = await browser.newContext({ storageState: user.storageState });
    const page = await context.newPage();

    await ask(page, `how do tides work ${uniqueTag()}`);

    await expect(page.locator("[data-slot=ask-box] [role=alert]")).toContainText(
      "No more explanations today",
    );

    await expect(page.getByRole("link", { name: "Create a free account" })).toHaveCount(0);

    await context.close();
  });
});
