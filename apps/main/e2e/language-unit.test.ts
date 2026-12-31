import { db, eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { answerLiveCalls } from "./live-peer";

const RENTING_UNIT = "Alugando um apartamento";

test.describe("Language unit page", () => {
  test("opens a unit of the plan and runs a practice call to its saved result", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "language" }, async ({ page, user }) => {
      await answerLiveCalls(page, "answers");

      const calls = () =>
        db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id));

      const before = await calls();

      await page.goto("/plan");

      await page.getByRole("button", { name: "Plan options" }).click();
      await page.getByRole("menuitem", { name: "Units" }).click();

      await page
        .getByRole("dialog", { name: "Units" })
        .getByRole("link", { name: new RegExp(RENTING_UNIT, "u") })
        .click();

      await expect(page).toHaveURL(/\/content\/units\/[\da-f-]{36}$/u);

      await page.getByRole("link", { name: "Practice a conversation" }).click();

      await expect(page.getByRole("radio", { name: "2 min" })).toBeChecked();

      await expect(calls()).resolves.toBe(before);

      await page.getByRole("button", { name: /^Call /u }).click();

      await expect(
        page.getByRole("log", { name: "Conversation" }).getByText("Hi! Are you calling"),
      ).toBeVisible();

      await page.getByRole("button", { exact: true, name: "End" }).click();

      await expect(page.getByRole("heading", { name: "Call ended" })).toBeVisible();

      const conversation = foundRow(
        await db.query.languageConversations.findFirst({
          where: { kind: "practice", userId: user.id },
        }),
      );

      expect(conversation).toMatchObject({ minutes: 2, status: "completed" });
    });
  });
});
