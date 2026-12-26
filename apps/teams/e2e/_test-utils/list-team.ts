import { type Page } from "@playwright/test";

/** In "Who was there", puts a team on the list, where each of them comes ticked. */
export async function listTeam(page: Page, group: string): Promise<void> {
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: group }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
}
