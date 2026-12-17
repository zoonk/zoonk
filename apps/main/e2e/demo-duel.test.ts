import { pressAnswerKey } from "./answer-key";
import { type Page, expect, test } from "./fixtures";

/** Five right answers of seven win; three wrong ones end the challenge, since a win is out of reach. */
const WRONG_ANSWERS = [
  "It always travels in a straight line",
  "A kind of electron",
  "The electron splits in two",
];

const QUESTIONS = 7;

async function answerWrong(page: Page, number: number) {
  await expect(
    page.getByRole("progressbar", { name: `Question ${number} of ${QUESTIONS}` }),
  ).toBeAttached();

  const option = page.getByRole("radio", { exact: true, name: WRONG_ANSWERS[number - 1] });
  await pressAnswerKey(page, option);

  await expect(option).toBeChecked();

  await page.keyboard.press("Enter");

  await expect(page.getByRole("status")).toHaveText(/^Blocked/u);

  await page.keyboard.press("Enter");
}

test.describe("Example challenge", () => {
  test("a visitor's wrong answers end on a loss, never on a win", async ({ page }) => {
    await page.goto("/demo/duel");

    for (let number = 1; number <= WRONG_ANSWERS.length; number += 1) {
      // oxlint-disable-next-line no-await-in-loop -- A duel is answered one question at a time.
      await answerWrong(page, number);
    }

    await expect(page.getByRole("heading", { name: "The Trickster won this one" })).toBeVisible();
    await expect(page.getByText("You beat the Trickster!")).toHaveCount(0);
  });
});
