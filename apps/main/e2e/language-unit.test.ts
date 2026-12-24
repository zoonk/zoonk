import { countRows, prisma } from "@zoonk/db";
import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { answerLiveCalls } from "./live-peer";

const RENTING_UNIT = "Alugando um apartamento";

test.describe("Language unit page", () => {
  test("opens the unit from the Plan and runs a practice call to its saved result", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "language" }, async ({ page, user }) => {
      await answerLiveCalls(page, "answers");

      const calls = () =>
        countRows(prisma.orm.public.LanguageConversation.where({ userId: user.id }));

      const before = await calls();

      await page.goto("/plan");

      await page
        .getByRole("list", { name: "Your path" })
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

      const conversation = await prisma.orm.public.LanguageConversation.where({
        kind: "practice",
        userId: user.id,
      }).firstOrThrow();

      expect(conversation).toMatchObject({ minutes: 2, status: "completed" });
    });
  });
});
