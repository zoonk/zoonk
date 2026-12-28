import { type Page } from "@playwright/test";

/** Opens a question of the teacher's own in the test on the screen, with its words. */
export async function startOwnQuestion(page: Page, text: string): Promise<void> {
  await page.getByRole("button", { exact: true, name: "Add a question" }).click();
  await page.getByRole("button", { name: "Write your own" }).click();
  await page.getByRole("textbox", { exact: true, name: "Your own question" }).fill(text);
}
