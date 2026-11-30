import { type Page, expect } from "@playwright/test";
import { addSeededMock } from "@zoonk/core/seed/add-seeded-mock";
import { prisma } from "@zoonk/db";
import { typesetNumbers } from "@zoonk/learn/rich-text/rich-text-typography";
import { answerForMockHeading } from "./anytime-mock-fixtures";

type ChoiceOption = { isCorrect: boolean; text: string };

function isChoiceOption(value: unknown): value is ChoiceOption {
  return typeof value === "object" && value !== null && "isCorrect" in value && "text" in value;
}

function readQuestion(content: unknown): string {
  const question =
    content && typeof content === "object" && "question" in content ? content.question : "";

  return typeof question === "string" ? question : "";
}

function readOptions(content: unknown): ChoiceOption[] {
  const options =
    content && typeof content === "object" && "options" in content ? content.options : [];

  return Array.isArray(options) ? options.filter((option) => isChoiceOption(option)) : [];
}

export async function addTodayMock({ goalId, userId }: { goalId: string; userId: string }) {
  const { blockId, examBlueprintId, planItemId } = await addSeededMock({ goalId, userId });

  const reserve = await prisma.item.findMany({
    where: { examBlueprintId, format: "multipleChoice", mockOnly: true },
  });

  const answers = new Map(
    reserve.map((item) => {
      const options = readOptions(item.content);

      return [
        typesetNumbers({ group: false, locale: "en", text: readQuestion(item.content) }),
        {
          right: typesetNumbers({
            group: false,
            locale: "en",
            text: options.find((option) => option.isCorrect)?.text ?? "",
          }),
          wrong: typesetNumbers({
            group: false,
            locale: "en",
            text: options.find((option) => !option.isCorrect)?.text ?? "",
          }),
        },
      ] as const;
    }),
  );

  return { answers, blockId, planItemId };
}

type MockAnswers = Awaited<ReturnType<typeof addTodayMock>>["answers"];

const UNSURE_TIP = "Check it again before you hand in. Your result shows how these answers went.";

async function handInMock(page: Page) {
  const sheet = page.getByRole("complementary", { name: "Answer sheet" });

  await expect(sheet.getByRole("button", { name: "Question 2, not sure" })).toBeVisible();
  await expect(sheet.getByText("2 not sure")).toBeVisible();
  await sheet.getByRole("button", { name: "Hand in" }).click();

  const dialog = page.getByRole("alertdialog");

  await expect(dialog).toContainText("You're not sure of 2 answers.");
  await dialog.getByRole("button", { name: "Hand in" }).click();
}

async function markUnsure(page: Page, { firstPress }: { firstPress: boolean }) {
  const button = page.getByRole("button", { exact: true, name: "Not sure" });

  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");

  await expect(page.getByText(UNSURE_TIP)).toBeVisible({ visible: firstPress });
}

/** Coming back to the question the tip opened on doesn't show it again: only a press does. */
async function revisitFirstQuestion(page: Page) {
  const sheet = page.getByRole("complementary", { name: "Answer sheet" });

  await expect(page.getByText(UNSURE_TIP)).toBeHidden();
  await sheet.getByRole("button", { name: "Question 1, not sure" }).click();
  await expect(page.getByText(/^Question 1 of \d+/u)).toBeVisible();
  await expect(page.getByText(UNSURE_TIP)).toBeHidden();
  await sheet.getByRole("button", { exact: true, name: "Question 2" }).click();
  await expect(page.getByText(/^Question 2 of \d+/u)).toBeVisible();
}

async function answerMockQuestion(
  page: Page,
  { answers, number, total }: { answers: MockAnswers; number: number; total: number },
) {
  await expect(page.getByText(new RegExp(`^Question ${number} of \\d+`, "u"))).toBeVisible();

  if (number === 2) {
    await revisitFirstQuestion(page);
  }

  const main = page.getByRole("main");
  const heading = (await main.getByRole("heading", { level: 2 }).textContent()) ?? "";
  const answer = answerForMockHeading({ answers, heading });
  const isFirst = number === 1;

  await page.getByRole("radio", { name: isFirst ? answer.wrong : answer.right }).click();

  if (number <= 2) {
    await markUnsure(page, { firstPress: isFirst });
  }

  if (number === total) {
    await handInMock(page);
    return;
  }

  await page.getByRole("button", { name: "Next" }).click();
}

export async function playMock({ answers, page }: { answers: MockAnswers; page: Page }) {
  const counter = await page.getByText(/^Question 1 of \d+/u).textContent();
  const total = Number(/of (?<total>\d+)/u.exec(counter ?? "")?.groups?.total ?? 0);

  for (let number = 1; number <= total; number += 1) {
    // oxlint-disable-next-line no-await-in-loop -- A mock is answered one question at a time.
    await answerMockQuestion(page, { answers, number, total });
  }
}
