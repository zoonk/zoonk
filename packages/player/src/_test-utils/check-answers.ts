import { expect } from "vitest";
import { type Locator, page } from "vitest/browser";

export const RIGHT_OPTION = "Where the electron is most likely to be found";
export const WRONG_OPTION = "The electron's exact path";

export function verdictLine(text: string) {
  return page.getByRole("status").filter({ hasText: text });
}

export async function next() {
  await page.getByRole("button", { name: /^Continue/u }).click();
}

async function check(option: string, screen: Pick<Locator, "getByRole"> = page) {
  await screen.getByRole("radio", { name: option }).click();
  await screen.getByRole("button", { name: /^Check/u }).click();
}

export async function answer(
  option: string,
  expected: string,
  screen: Pick<Locator, "getByRole"> = page,
) {
  await check(option, screen);

  await expect.element(screen.getByRole("status").filter({ hasText: expected })).toBeVisible();
}

export async function answerAndContinue(option: string) {
  await check(option);
  await next();
}

/** Answers the teaching check right and goes on to the next screen. */
export function answerRightAndContinue() {
  return answerAndContinue(RIGHT_OPTION);
}
