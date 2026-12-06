import { prisma } from "@zoonk/db";
import { holdScripts } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import { createLanguageLearner } from "./language-learner";
import { asPersona } from "./learn-personas";
import { answerLiveCalls } from "./live-peer";

const RENTING_UNIT = "Alugando um apartamento";

test.describe("Language unit page", () => {
  test("opens the unit from the Plan and runs a practice call to its saved result", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "language" }, async ({ page, user }) => {
      await answerLiveCalls(page, "answers");
      await page.goto("/plan");

      await page
        .getByRole("list", { name: "Your path" })
        .getByRole("link", { name: new RegExp(RENTING_UNIT, "u") })
        .click();

      await expect(page).toHaveURL(/\/content\/units\/[\da-f-]{36}$/u);

      await page.getByRole("button", { name: "Practice a conversation" }).click();
      const call = page.getByRole("dialog", { name: "Practice a conversation" });
      await call.getByRole("button", { name: "Continue" }).click();

      await expect(page).toHaveURL(/\/conversation\/[\da-f-]{36}$/u);

      await page.getByRole("button", { name: /^Call /u }).click();

      await expect(
        page.getByRole("log", { name: "Conversation" }).getByText("Hi! Are you calling"),
      ).toBeVisible();

      await page.getByRole("button", { exact: true, name: "End" }).click();

      await expect(page.getByRole("list", { name: "2 of 3 stars" })).toBeVisible();

      const conversation = await prisma.languageConversation.findFirstOrThrow({
        where: { kind: "practice", userId: user.id },
      });

      expect(conversation).toMatchObject({ minutes: 2, status: "completed" });
    });
  });

  test("Practice a conversation pressed before the page hydrates opens its sheet once it does", async ({
    browser,
  }) => {
    const learner = await createLanguageLearner();
    const context = await browser.newContext({ storageState: learner.user.storageState });
    const page = await context.newPage();

    const release = await holdScripts(page);
    await page.goto(`/content/units/${learner.renting.id}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Practice a conversation" }).click();
    await release();

    const call = page.getByRole("dialog", { name: "Practice a conversation" });

    await expect(call.getByRole("button", { name: "Continue" })).toBeVisible();

    await context.close();
  });

  test("leaving while its call starts keeps the learner where they went", async ({ browser }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const context = await browser.newContext({ storageState: learner.user.storageState });
    const page = await context.newPage();
    await page.goto(`/content/units/${learner.renting.id}`);
    await page.getByRole("button", { name: "Practice a conversation" }).click();
    const call = page.getByRole("dialog", { name: "Practice a conversation" });
    await call.getByText("1 min", { exact: true }).click();

    await expect(call.getByRole("radio", { exact: true, name: "1 min" })).toBeChecked();

    const followed = await holdActionAnswer(page, `/content/units/${learner.renting.id}`, {
      away: /\/conversation\//u,
      start: () => call.getByRole("button", { name: "Continue" }).click(),
      whileHeld: async () => {
        await page.keyboard.press("Escape");

        await expect(call).toBeHidden();

        await page
          .getByRole("navigation", { name: "Learning tabs" })
          .getByRole("link", { name: /^Today\b/u })
          .click();

        await expect(page).toHaveURL(/\/today$/u);
      },
    });

    expect(followed).toBe(false);
    await expect(page).toHaveURL(/\/today$/u);

    await context.close();
  });
});
