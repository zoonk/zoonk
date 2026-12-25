import { db, foundRow } from "@zoonk/db";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";
import { SHORT_TITLES, createWrittenExamGoal, startWrittenQuestion } from "./written-exam-fixtures";

const DRAFT = "Internal control is done by each branch over its own acts.";

test.describe("Written exam practice", () => {
  test("Today's tap starts the written question, and its draft follows the learner to another device", async ({
    browser,
  }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);

    try {
      const { blockId } = await startWrittenQuestion(page);

      await expect(page.getByRole("heading", { level: 1, name: SHORT_TITLES })).toBeVisible();

      await page.getByRole("button", { exact: true, name: "Write" }).click();
      const field = page.getByLabel("Your answer");

      const saved = page.waitForResponse(
        (response) => response.request().method() === "PUT" && response.ok(),
      );

      await field.fill(DRAFT);

      await expect(page.getByText("about 1 of 30 lines")).toBeVisible();

      await saved;

      // With the question's panel closed, a long question must not push the field off the screen.
      await page.getByRole("button", { name: "Collapse sidebar" }).click();

      await expect(field).toBeInViewport();

      await expect
        .poll(async () => {
          const block = foundRow(
            await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }),
          );

          return JSON.stringify(block.payload).includes(DRAFT);
        })
        .toBe(true);

      const other = await openAs(browser, learner.user);

      try {
        await other.goto("/today");

        await other
          .getByRole("main")
          .getByRole("button", { exact: true, name: "Continue" })
          .click();

        await expect(other).toHaveURL(new RegExp(`/essay/${blockId}`, "u"));
        await expect(other.getByRole("button", { exact: true, name: "Write" })).toBeHidden();

        await other.getByRole("button", { exact: true, name: "Continue" }).click();

        await expect(other.getByLabel("Your answer")).toHaveValue(DRAFT);

        // E2E never reaches a model, so grading fails as an outage would and the text stays.
        await other.getByRole("button", { name: "Grade answer" }).click();

        await expect(
          other.getByText(/That didn’t go through\. Your text is still here\./u),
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
    const missing = await createWrittenExamGoal({ prompts: false });
    const waiting = await openAs(browser, missing.user);

    try {
      // The run's model never answers in E2E, so the question stays in writing.
      await waiting.goto("/today");
      await waiting.getByRole("main").getByRole("button", { exact: true, name: "Start" }).click();

      await expect(waiting).toHaveURL(/\/session\?.*writing=essay/u);

      const steps = waiting.getByRole("progressbar", { name: "Writing your question" });

      await expect(steps).toBeVisible();

      // The run belongs to the tap, not the address: a reload follows it and starts nothing.
      const starts: string[] = [];

      waiting.on("request", (request) => {
        if (request.method() === "POST" && request.headers()["next-action"]) {
          starts.push(request.url());
        }
      });

      await waiting.reload();

      await expect(steps).toBeVisible();
      expect(starts).toHaveLength(0);
    } finally {
      await waiting.context().close();
    }
  });
});
