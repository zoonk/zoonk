import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";

export async function openScreenOptions() {
  await page.getByRole("button", { name: /^(?:Screen|Question) options$/u }).click();

  await expect.element(page.getByRole("menu")).toBeVisible();
}

export async function closeScreenOptions() {
  await userEvent.keyboard("{Escape}");

  await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
}

export async function chooseScreenOption(name: string) {
  await openScreenOptions();
  await page.getByRole("menuitem", { name }).click();
}
