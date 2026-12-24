import { type Page, expect } from "@playwright/test";
import { and, jsonAt, prisma } from "@zoonk/db";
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

/**
 * The mock a persona in the `mock-in-progress` state is sitting: its block, and the right and
 * wrong option of each question its paper asks.
 */
export async function readRunningMock({ goalId, userId }: { goalId: string; userId: string }) {
  const block = await prisma.orm.public.StudySessionBlock.where((row, tools) =>
    and(
      jsonAt(tools, row.payload, ["longTask", "kind"]).eq("mock"),
      row.session.some((session) => session.goalId.eq(goalId)),
      row.status.eq("active"),
    ),
  ).firstOrThrow();

  const paper = await prisma.orm.public.Item.where((row) =>
    and(
      row.format.eq("multipleChoice"),
      row.mockUses.some((mockUse) => mockUse.userId.eq(userId)),
    ),
  ).all();

  const answers = new Map(
    paper.map((item) => {
      const options = readOptions(item.content);

      return [
        readQuestion(item.content),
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

  return { answers, blockId: block.id };
}

type MockAnswers = Awaited<ReturnType<typeof readRunningMock>>["answers"];

const UNSURE_TIP = "Check it again before you hand in. Your result shows how these answers went.";

async function handInMock(page: Page) {
  const sheet = page.getByRole("complementary", { name: "Answer sheet" });

  await expect(sheet.getByRole("button", { name: "Question 2, not sure" })).toBeVisible();
  await expect(sheet.getByText("2 not sure")).toBeVisible();
  await page.getByRole("button", { exact: true, name: "Hand in" }).click();

  const dialog = page.getByRole("alertdialog");

  await expect(dialog).toContainText("You’re not sure of 2 answers.");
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
