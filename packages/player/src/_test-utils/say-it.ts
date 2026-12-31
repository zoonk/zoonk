import { page } from "vitest/browser";

/** One take: Record, then Stop. */
export async function sayIt() {
  await page.getByRole("button", { name: "Record" }).click();
  await page.getByRole("button", { name: /^Stop/u }).click();
}
