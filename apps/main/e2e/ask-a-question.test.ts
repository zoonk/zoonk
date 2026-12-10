import { prisma } from "@zoonk/db";
import { expect, test } from "./fixtures";
import { LONG_NOTES, LONG_NOTES_TITLE, pasteInto } from "./paste";

test.describe("Ask a question", () => {
  test("a visitor's notes with no question are explained as a page of their own", async ({
    page,
  }) => {
    const box = page.getByRole("textbox", { exact: true, name: "Explain" });

    await page.goto("/features/short-lessons");
    await pasteInto(box, LONG_NOTES);

    await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);

    await page.getByRole("button", { name: "Explain this page" }).click();

    await expect(page).toHaveURL(/\/explain\/[0-9a-f-]{36}$/u);

    const goalId = new URL(page.url()).pathname.split("/").at(-1) ?? "";

    await expect(
      prisma.goal.findUniqueOrThrow({
        select: { _count: { select: { goalSources: true } }, kind: true },
        where: { id: goalId },
      }),
    ).resolves.toEqual({ _count: { goalSources: 1 }, kind: "explain" });
  });
});
