import { instant } from "@next/playwright";
import { type Locator, type Page } from "@playwright/test";
import { deliverWritingGrade } from "@zoonk/core/exams/essays/writing-guide";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";
import {
  POINTS_GRADE,
  SHORT_TITLES,
  addGradedAnswer,
  createWrittenExamGoal,
  startWrittenQuestion,
} from "./written-exam-fixtures";

async function savedDraftText(blockId: string): Promise<string | null> {
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
  const payload: unknown = block.payload;

  if (typeof payload !== "object" || payload === null || !("writing" in payload)) {
    return null;
  }

  const { writing } = payload;

  return typeof writing === "object" &&
    writing !== null &&
    "draft" in writing &&
    typeof writing.draft === "object" &&
    writing.draft !== null &&
    "text" in writing.draft &&
    typeof writing.draft.text === "string"
    ? writing.draft.text
    : null;
}

async function admissionOf(blockId: string): Promise<string> {
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
  const payload: unknown = block.payload;

  if (
    typeof payload === "object" &&
    payload !== null &&
    "writing" in payload &&
    typeof payload.writing === "object" &&
    payload.writing !== null &&
    "admissionId" in payload.writing &&
    typeof payload.writing.admissionId === "string"
  ) {
    return payload.writing.admissionId;
  }

  throw new Error("Expected an admitted writing block");
}

function isDraftSave(page: Page, status: (code: number) => boolean) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().endsWith("/draft") &&
      status(response.status()),
  );
}

/** Today's tap admits the question; the editor opens on it. */
async function openEditor(page: Page) {
  const started = await startWrittenQuestion(page);
  await page.getByRole("button", { exact: true, name: "Write" }).click();
  return { ...started, field: page.getByLabel("Your answer") };
}

/** Opens the written subject and presses its link to `path`, with nothing the server reads at the tap. */
async function pressFromSubject(page: Page, { path, shown }: { path: string; shown: Locator }) {
  const prefetched = waitForFullPrefetch(page, path);
  await page.goto("/plan/short");
  const link = page.getByRole("main").locator(`a[href="${path}"]`);
  await expectHydrated(link);
  await prefetched;

  await instant(page, async () => {
    await link.click();

    await expect(shown).toBeVisible();
  });
}

test.describe("Written answer drafts", () => {
  test("an open answer and a graded one show from their links' prefetch", async ({ browser }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);

    try {
      await page.goto("/plan/short");
      const write = page.getByRole("button", { exact: true, name: "Write" });
      await write.click();

      await expect(page).toHaveURL(/\/essay\/[\w-]+/u);

      const blockId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
      await write.click();
      const saved = isDraftSave(page, (code) => code === 200);
      await page.getByLabel("Your answer").fill("A sentence to come back to");
      await saved;

      await pressFromSubject(page, {
        path: `/essay/${blockId}`,
        shown: page.getByRole("button", { exact: true, name: "Continue" }),
      });

      await page.getByRole("button", { exact: true, name: "Continue" }).click();

      await expect(page.getByLabel("Your answer")).toHaveValue("A sentence to come back to");

      const { sessionId } = foundRow(
        await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }),
      );

      await addGradedAnswer({
        blockId,
        itemId: learner.items[0]!.id,
        sessionId,
        userId: learner.user.id,
      });

      const attempt = foundRow(
        await db.query.attempts.findFirst({ where: { userId: learner.user.id } }),
      );

      await pressFromSubject(page, {
        path: `/essay/answers/${attempt.id}`,
        shown: page.getByRole("main").getByText(/of 30/u).first(),
      });
    } finally {
      await page.context().close();
    }
  });

  test("a device with an older copy asks before replacing a newer draft, and replaces nothing until answered", async ({
    browser,
  }) => {
    const learner = await createWrittenExamGoal();

    const [first, second] = await Promise.all([
      openAs(browser, learner.user),
      openAs(browser, learner.user),
    ]);

    try {
      const { blockId, field: firstField } = await openEditor(first);
      await second.goto(`/essay/${blockId}`);
      await second.getByRole("button", { exact: true, name: "Write" }).click();
      const secondField = second.getByLabel("Your answer");

      const saved = isDraftSave(first, (code) => code === 200);
      await firstField.fill("New server draft");
      await saved;

      const conflict = isDraftSave(second, (code) => code === 409);
      await secondField.fill("Stale device draft");
      await conflict;

      const dialog = second.getByRole("alertdialog", {
        name: "This answer changed on another device",
      });

      await expect(dialog).toBeVisible();

      await expect(dialog.getByRole("definition")).toHaveText([
        "Stale device draft",
        "New server draft",
      ]);

      await expect(dialog).toContainText("The version you choose will replace the other one.");
      await expect(secondField).toHaveValue("Stale device draft");
      expect(await savedDraftText(blockId)).toBe("New server draft");

      const keep = dialog.getByRole("button", { name: "Keep this one" });

      await expect(keep).toHaveAttribute("aria-keyshortcuts", "Enter");
      await expect(dialog).toBeFocused();

      await second.keyboard.press("Escape");

      await expect(dialog).toBeVisible();
      await expect(dialog).toBeFocused();
      await expect(secondField).toHaveValue("Stale device draft");
      expect(await savedDraftText(blockId)).toBe("New server draft");

      await second.keyboard.press("Enter");

      await expect.poll(() => savedDraftText(blockId)).toBe("Stale device draft");

      // The first device's next save finds it, asks, and takes it on "Use the other".
      const secondConflict = isDraftSave(first, (code) => code === 409);
      await firstField.fill("New server draft, edited");
      await secondConflict;

      await first
        .getByRole("alertdialog", { name: "This answer changed on another device" })
        .getByRole("button", { name: "Use the other" })
        .click();

      await expect(firstField).toHaveValue("Stale device draft");
      expect(await savedDraftText(blockId)).toBe("Stale device draft");
    } finally {
      await Promise.all([first.context().close(), second.context().close()]);
    }
  });

  test("a save in one tab preserves the unsaved answer in another tab", async ({ browser }) => {
    const learner = await createWrittenExamGoal();
    const first = await openAs(browser, learner.user);
    const context = first.context();
    const { promise: held, resolve: release } = Promise.withResolvers<null>();

    try {
      const { blockId, field: firstField } = await openEditor(first);
      const second = await context.newPage();
      await second.goto(`/essay/${blockId}`);
      await second.getByRole("button", { exact: true, name: "Write" }).click();

      await first.route("**/draft", async (route) => {
        await held;
        await route.continue();
      });

      await second.route("**/draft", (route) => route.abort());

      const sending = first.waitForRequest((request) => request.url().endsWith("/draft"));
      await firstField.fill("First tab");
      await sending;
      await second.getByLabel("Your answer").fill("Unsaved in the second tab");

      await expect(second.getByText("Not saved yet. It’s kept on this device.")).toBeVisible();

      release(null);
      await first.getByRole("link", { exact: true, name: "Leave" }).click();

      await expect(first).toHaveURL(/\/today/u);
      expect(await savedDraftText(blockId)).toBe("First tab");

      const kept = await second.evaluate((id) => localStorage.getItem(`writing:${id}`), blockId);

      expect(kept).toContain("Unsaved in the second tab");
    } finally {
      release(null);
      await context.close();
    }
  });

  test("leaving right after typing saves the last edit for another device", async ({ browser }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);

    try {
      const { blockId, field } = await openEditor(page);
      await field.fill("Final paragraph");
      await page.getByRole("link", { exact: true, name: "Leave" }).click();

      await expect(page).toHaveURL(/\/today/u);
      expect(await savedDraftText(blockId)).toBe("Final paragraph");

      const other = await openAs(browser, learner.user);

      try {
        await other.goto(`/essay/${blockId}`);
        await other.getByRole("button", { exact: true, name: "Continue" }).click();

        await expect(other.getByLabel("Your answer")).toHaveValue("Final paragraph");
      } finally {
        await other.context().close();
      }
    } finally {
      await page.context().close();
    }
  });

  test("closing the tab right after typing saves the last edit", async ({ browser }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);
    const context = page.context();

    try {
      const { blockId, field } = await openEditor(page);
      await field.fill("Typed just before closing the tab");
      await page.close({ runBeforeUnload: true });

      await expect.poll(() => savedDraftText(blockId)).toBe("Typed just before closing the tab");
    } finally {
      await context.close();
    }
  });

  test("offline, leaving asks first, and the text is saved when the connection is back with no new keystroke", async ({
    browser,
  }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);
    const notSaved = page.getByText("Not saved yet. It’s kept on this device.");

    try {
      const { blockId } = await startWrittenQuestion(page);
      const write = page.getByRole("button", { exact: true, name: "Write" });

      await expect(write).toBeEnabled();

      // The connection can drop before any script requested on opening the editor arrives.
      await page.route("**/_next/static/**/*.js", (route) => route.abort());
      await write.click();
      const field = page.getByLabel("Your answer");

      await expect(field).toBeVisible();

      await page.context().setOffline(true);
      await field.fill("Typed on the train");

      await expect(notSaved).toBeVisible();

      // Leaving still asks first, though the connection is gone.
      await page.getByRole("link", { exact: true, name: "Leave" }).click();

      await page
        .getByRole("alertdialog", { name: "Your answer isn’t saved yet" })
        .getByRole("button", { name: "Keep writing" })
        .click();

      await page.context().setOffline(false);

      await expect.poll(() => savedDraftText(blockId)).toBe("Typed on the train");
      await expect(notSaved).toBeHidden();
    } finally {
      await page.context().close();
    }
  });

  test("a grade replayed for the first answer keeps later edits until its rewrite, which opens to write even when emptied", async ({
    browser,
  }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);
    const first = "The version sent first";
    const changed = "The version sent first, then edited";

    try {
      const { blockId, field, sessionId } = await openEditor(page);
      await field.fill(first);
      const admissionId = await admissionOf(blockId);

      const admission = foundRow(
        await db.query.writingAdmissions.findFirst({ where: { id: admissionId } }),
      );

      let graded: Awaited<ReturnType<typeof addGradedAnswer>> | undefined;

      // Record the first grade without a model call, then lose its response.
      await page.route("**/submissions", async (route) => {
        if (graded) {
          await route.fulfill({ json: graded });
          return;
        }

        graded = await addGradedAnswer({
          admissionId,
          blockId,
          grade: {
            ...POINTS_GRADE,
            content: { high: 30, low: 30 },
            deduction: { high: 0, low: 0 },
            errors: [],
            nextStep: null,
            rows: POINTS_GRADE.rows.map((row) => ({ ...row, earned: row.max })),
            total: { high: 30, low: 30 },
          },
          itemId: admission.itemIds[0]!,
          sessionId,
          text: first,
          userId: learner.user.id,
        });

        await route.abort();
      });

      await page.getByRole("button", { name: "Grade answer" }).click();

      await expect(page.getByText(/That didn’t go through/u)).toBeVisible();

      let lateSaves = 0;

      await page.route("**/draft", async (route) => {
        lateSaves += 1;
        await route.fulfill({ status: 409 });
      });

      await field.fill(changed);
      await page.getByRole("button", { name: "Grade answer" }).click();

      const note = page.getByText(
        "This grade is for the version you sent first. Your changes are kept for your rewrite.",
      );

      const rewrite = page.getByRole("button", { exact: true, name: "Rewrite" });

      const heading = page.getByRole("heading", { level: 1 });

      const walkOn = page.getByRole("button", { exact: true, name: "Continue" });

      // The result walks one screen at a time; the unsent edits stay in the bar's note on each,
      // and the last one offers the rewrite that brings them back.
      await expect(note).toBeVisible();
      await expect(heading).toHaveAccessibleName("Estimated score 30 of 30");
      await expect(heading).toBeFocused();
      await expect(rewrite).toBeHidden();

      await walkOn.click();

      await expect(note).toBeVisible();
      await expect(rewrite).toBeVisible();
      await expect(page.getByRole("button", { exact: true, name: "Skip" })).toBeVisible();

      const savesBeforeLeaving = lateSaves;
      await page.getByRole("link", { exact: true, name: "Leave" }).click();

      await expect(page).toHaveURL(/\/today$/u);

      await page.goto(`/essay/${blockId}`);
      await page.reload();

      await expect(note).toBeVisible();
      expect(lateSaves).toBe(savesBeforeLeaving);

      await page.unroute("**/draft");
      await walkOn.click();
      await page.getByRole("button", { exact: true, name: "Skip" }).click();

      await expect
        .poll(async () => {
          const block = foundRow(
            await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }),
          );

          return block.status;
        })
        .toBe("completed");

      await page.goto(`/essay/${blockId}`);

      await expect(note).toBeVisible();
      await expect(rewrite).toBeVisible();

      const attempt = foundRow(
        await db.query.attempts.findFirst({ where: { userId: learner.user.id } }),
      );

      await page.goto(`/essay/answers/${attempt.id}`);

      await expect(note).toBeVisible();

      await rewrite.click();
      await page.getByRole("button", { exact: true, name: "Continue" }).click();
      const rewritten = page.getByLabel("Rewrite what needs work");

      await expect(rewritten).toHaveValue(changed);

      await rewritten.fill("");

      await expect.poll(() => savedDraftText(blockId)).toBe("");

      await page.goto(`/essay/${blockId}`);
      await page.getByRole("button", { exact: true, name: "Write" }).click();

      await expect(rewritten).toHaveValue("");

      // The rewrite of a finished block, graded here, walks from its score; Done leaves it finished.
      await rewritten.fill(changed);
      await page.unroute("**/submissions");

      await page.route("**/submissions", (route) =>
        route.fulfill({
          json: {
            attemptId: crypto.randomUUID(),
            grade: deliverWritingGrade({ grade: POINTS_GRADE, previous: null, text: changed }),
            submittedAt: new Date().toISOString(),
            text: changed,
          },
        }),
      );

      await page.getByRole("button", { name: "Grade rewrite" }).click();

      await expect(heading).toHaveAccessibleName(/^After feedback .+ of 30$/u);
      await expect(heading).toBeFocused();

      const done = page.getByRole("link", { exact: true, name: "Done" });

      // Score, fix, corrections, then everything, where Done is.
      await expect(done).toBeHidden();

      await walkOn.click();
      await walkOn.click();
      await walkOn.click();

      await expect(done).toBeVisible();
      await expect(rewrite).toBeHidden();
    } finally {
      await page.context().close();
    }
  });

  test("with nothing kept on the device, edits typed after a replayed grade still open its rewrite in the same visit", async ({
    browser,
  }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);
    const first = "The version sent first";
    const changed = "The version sent first, then edited";

    try {
      const { blockId, field, sessionId } = await openEditor(page);
      await field.fill(first);
      const admissionId = await admissionOf(blockId);

      const admission = foundRow(
        await db.query.writingAdmissions.findFirst({ where: { id: admissionId } }),
      );

      const graded = await addGradedAnswer({
        admissionId,
        blockId,
        itemId: admission.itemIds[0]!,
        sessionId,
        text: first,
        userId: learner.user.id,
      });

      await page.route("**/submissions", (route) => route.fulfill({ json: graded }));

      // A full store: the device keeps no writing from here on.
      await page.evaluate((key) => {
        localStorage.removeItem(key);
        let size = 4_194_304;
        let index = 0;

        while (size > 0) {
          try {
            localStorage.setItem(`fill:${index}`, "x".repeat(size));
            index += 1;
          } catch {
            size = Math.floor(size / 2);
          }
        }
      }, `writing:${blockId}`);

      await field.fill(changed);
      await page.getByRole("button", { name: "Grade answer" }).click();

      await expect(
        page.getByText(
          "This grade is for the version you sent first. Your changes are kept for your rewrite.",
        ),
      ).toBeVisible();

      const walkOn = page.getByRole("button", { exact: true, name: "Continue" });

      await walkOn.click();
      await walkOn.click();
      await walkOn.click();
      await page.getByRole("button", { exact: true, name: "Rewrite" }).click();

      await expect(page.getByLabel("Rewrite what needs work")).toHaveValue(changed);
    } finally {
      await page.context().close();
    }
  });

  test("rewriting a replayed answer that another device rewrote and graded since shows that newer answer, and its own rewrite offers the edits made here", async ({
    browser,
  }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);
    const first = "The version sent first";
    const changed = "The version sent first, then edited here";
    const elsewhere = "The version rewritten on another device";

    try {
      const { blockId, field, sessionId } = await openEditor(page);
      await field.fill(first);
      const admissionId = await admissionOf(blockId);

      const admission = foundRow(
        await db.query.writingAdmissions.findFirst({ where: { id: admissionId } }),
      );

      const graded = await addGradedAnswer({
        admissionId,
        blockId,
        itemId: admission.itemIds[0]!,
        sessionId,
        text: first,
        userId: learner.user.id,
      });

      // The first send's answer was lost; sent again with edits, it replays the first grade.
      await page.route("**/submissions", (route) => route.fulfill({ json: graded }));
      await field.fill(changed);
      await page.getByRole("button", { name: "Grade answer" }).click();

      const note = page.getByText(
        "This grade is for the version you sent first. Your changes are kept for your rewrite.",
      );

      await expect(note).toBeVisible();

      // Meanwhile another device rewrote that answer and had it graded.
      await addGradedAnswer({
        blockId,
        itemId: admission.itemIds[0]!,
        sessionId,
        text: elsewhere,
        userId: learner.user.id,
      });

      const starts: unknown[] = [];

      page.on("request", (request) => {
        if (request.method() === "POST" && request.url().endsWith("/starts")) {
          starts.push(request.postDataJSON());
        }
      });

      const admissions = await db.$count(
        tables.writingAdmissions,
        eq(tables.writingAdmissions.userId, learner.user.id),
      );

      const rewrite = page.getByRole("button", { exact: true, name: "Rewrite" });
      const walkOn = page.getByRole("button", { exact: true, name: "Continue" });

      // Score, fix, corrections, then everything, where the rewrite is.
      await walkOn.click();
      await walkOn.click();
      await walkOn.click();
      await rewrite.click();

      // Nothing starts: the newer answer shows instead, from its score, which takes the focus.
      await expect(note).toBeHidden();
      await expect(walkOn).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

      expect(starts).toStrictEqual([{ previousAttemptId: graded.attemptId }]);

      await expect(
        db.$count(tables.writingAdmissions, eq(tables.writingAdmissions.userId, learner.user.id)),
      ).resolves.toBe(admissions);

      // Leaving and coming back, the newer answer's rewrite asks which version to rewrite.
      await page.goto("/today");
      await page.goto(`/essay/${blockId}`);

      await walkOn.click();
      await walkOn.click();
      await walkOn.click();
      await rewrite.click();

      const dialog = page.getByRole("alertdialog", {
        name: "This answer changed on another device",
      });

      await expect(dialog.getByRole("definition")).toHaveText([changed, elsewhere]);

      let draftSaves = 0;

      page.on("request", (request) => {
        if (request.method() === "PUT" && request.url().endsWith("/draft")) {
          draftSaves += 1;
        }
      });

      // Reloaded before answering, the rewrite asks again, and nothing was saved meanwhile.
      await page.reload();

      await walkOn.click();
      await walkOn.click();
      await walkOn.click();
      await rewrite.click();

      await expect(dialog.getByRole("definition")).toHaveText([changed, elsewhere]);
      expect(draftSaves).toBe(0);
      await expect(savedDraftText(blockId)).resolves.toBeNull();

      await dialog.getByRole("button", { name: "Keep this one" }).click();

      await expect(page.getByLabel("Rewrite what needs work")).toHaveValue(changed);
      await expect.poll(() => savedDraftText(blockId)).toBe(changed);
    } finally {
      await page.context().close();
    }
  });
});

test.describe("A written question's start", () => {
  test("an address never shows a refusal: an unknown block is not found, and the learner's own shows its task", async ({
    browser,
  }) => {
    const learner = await createWrittenExamGoal();
    const page = await openAs(browser, learner.user);

    try {
      await page.goto(`/essay/${crypto.randomUUID()}?writing=limit&task=Invented`);

      await expect(page.getByText("No more grading today")).toHaveCount(0);
      await expect(page.getByText("Invented")).toHaveCount(0);

      const { blockId } = await startWrittenQuestion(page);

      const admissions = () =>
        db.$count(tables.writingAdmissions, eq(tables.writingAdmissions.userId, learner.user.id));

      const admitted = await admissions();
      await page.goto(`/essay/${blockId}?writing=limit&task=Invented`);

      await expect(page.getByRole("heading", { level: 1, name: SHORT_TITLES })).toBeVisible();
      await expect(page.getByText("No more grading today")).toHaveCount(0);
      expect(await admissions()).toBe(admitted);
    } finally {
      await page.context().close();
    }
  });
});
