import { prisma } from "@zoonk/db";
import { expect, test } from "./fixtures";
import { openAs } from "./study-day";
import { SHORT_TITLES, createWrittenExamDay } from "./written-exam-fixtures";

const DRAFT = "Internal control is done by each branch over its own acts.";

test.describe("Written exam practice", () => {
  test("Today's tap starts the written question, and its draft follows the learner to another device", async ({
    browser,
  }) => {
    const day = await createWrittenExamDay();
    const page = await openAs(browser, day.user);

    try {
      await page.goto("/today");
      await page.getByRole("button", { name: "Start" }).click();

      await expect(page).toHaveURL(new RegExp(`/essay/${day.blockId}`, "u"));
      await expect(page.getByRole("heading", { level: 1, name: SHORT_TITLES })).toBeVisible();

      await page.getByRole("button", { exact: true, name: "Write" }).click();
      const field = page.getByLabel("Your answer");

      const saved = page.waitForResponse(
        (response) => response.request().method() === "PUT" && response.ok(),
      );

      await field.fill(DRAFT);

      await expect(page.getByText("about 1 of 30 lines")).toBeVisible();

      await saved;

      await expect
        .poll(async () => {
          const block = await prisma.studySessionBlock.findUniqueOrThrow({
            where: { id: day.blockId },
          });

          return JSON.stringify(block.payload).includes(DRAFT);
        })
        .toBe(true);

      const other = await openAs(browser, day.user);

      try {
        await other.goto("/today");

        await expect(
          other.getByRole("button", {
            exact: true,
            name: "Write the 30-line question, draft saved",
          }),
        ).toBeVisible();

        const resume = other.getByRole("button", { exact: true, name: "Continue" });

        await expect(resume).toHaveAccessibleDescription(
          /^Write the 30-line question ?, draft saved$/u,
        );

        await resume.click();

        await expect(other).toHaveURL(new RegExp(`/essay/${day.blockId}`, "u"));
        await expect(other.getByRole("button", { exact: true, name: "Write" })).toBeHidden();

        await other.getByRole("button", { exact: true, name: "Continue" }).click();

        await expect(other.getByLabel("Your answer")).toHaveValue(DRAFT);

        // E2E never reaches a model, so grading fails as an outage would and the text stays.
        await other.getByRole("button", { name: "Grade answer" }).click();

        await expect(
          other.getByText(/That didn't go through\. Your text is still here\./u),
        ).toBeVisible();

        await expect(other.getByLabel("Your answer")).toHaveValue(DRAFT);
      } finally {
        await other.context().close();
      }
    } finally {
      await page.context().close();
    }
  });

  test("a question still being written shows its own wait and revisiting its address starts nothing", async ({
    browser,
  }) => {
    const missing = await createWrittenExamDay({ prompts: false });
    const waiting = await openAs(browser, missing.user);

    try {
      // The run's model never answers in E2E, so the question stays in writing.
      await waiting.goto("/today");
      await waiting.getByRole("button", { name: "Start" }).click();

      await expect(waiting).toHaveURL(new RegExp(`/essay/${missing.blockId}$`, "u"));

      await expect(
        waiting.getByRole("heading", { level: 1, name: "Writing your question…" }),
      ).toBeVisible();

      // The run belongs to the tap, not the address: a reload shows the task and starts nothing.
      const starts: string[] = [];

      waiting.on("request", (request) => {
        if (request.method() === "POST" && request.url().endsWith("/starts")) {
          starts.push(request.url());
        }
      });

      await waiting.reload();

      await expect(
        waiting.getByRole("heading", { name: "Write the 30-line question" }),
      ).toBeVisible();

      await expect(waiting.getByRole("button", { exact: true, name: "Write" })).toBeVisible();
      expect(starts).toHaveLength(0);
    } finally {
      await waiting.context().close();
    }
  });
});
