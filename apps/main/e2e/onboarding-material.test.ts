import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { expect, test } from "./fixtures";
import { stopRuns } from "./generation-run";
import { personalizeGoal, reachGoalOverview } from "./onboarding-fixtures";
import { LONG_NOTES, LONG_NOTES_TITLE, pasteInto } from "./paste";

const DRAFT_URL = /\/start\?draft=[0-9a-f-]{36}$/u;

function cellCycleCard({ draftId, prompt }: { draftId: string; prompt: string }) {
  return {
    goals: [
      {
        draft: {
          details: { onboardingId: draftId, subject: "the cell cycle" },
          displayName: "Cell cycle",
          kind: "exam",
          language: "en",
          prompt,
          title: "Pass the cell cycle test",
        },
        examDates: [],
        subjectIsDiscipline: false,
      },
    ],
    status: "goals",
  };
}

test.describe("A goal sent with the learner's material", () => {
  test("takes a long paste whole as material, asks to add it again once it can't be read, and creates the goal with it", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const words = `test on Friday ${uniqueTag()}`;
    const resumeReads = await stopRuns({ page });

    await page.goto("/start");
    const goalBox = page.getByRole("textbox", { name: "I want to" });
    const send = page.getByRole("button", { name: "Continue" });
    const attached = page.getByRole("list", { name: "Your material" });
    const removeNotes = page.getByRole("button", { name: `Remove ${LONG_NOTES_TITLE}` });

    await goalBox.fill(words);
    await pasteInto(goalBox, LONG_NOTES);

    await expect(attached).toContainText(LONG_NOTES_TITLE);
    await expect(goalBox).toHaveValue(words);

    await page.reload();

    await expect(attached).toContainText(LONG_NOTES_TITLE);
    await expect(goalBox).toHaveValue(words);

    await attached.getByRole("button", { exact: true, name: LONG_NOTES_TITLE }).click();

    await expect(page.getByRole("dialog", { name: "Your text" })).toContainText("Week 24");

    await page.getByRole("button", { exact: true, name: "Close" }).click();
    await send.click();

    await expect(page).toHaveURL(DRAFT_URL);

    const sent = foundRow(await db.query.onboardingDrafts.findFirst({ where: { prompt: words } }));

    expect(sent.materialIntent).toBeNull();

    await page.getByRole("button", { name: /^Back\b/u }).click();

    await db
      .delete(tables.learnerSources)
      .where(matching.learnerSources({ origin: "upload", userId: user.id }));

    await send.click();

    await expect(
      page.getByText(`We can’t read “${LONG_NOTES_TITLE}” anymore. Remove it and add it again.`),
    ).toBeVisible();

    await expect(attached).toContainText("Can’t be read anymore");
    await expect(goalBox).toHaveValue(words);

    await removeNotes.click();
    await pasteInto(goalBox, LONG_NOTES);

    await expect(removeNotes).toBeVisible();
    await expect(attached).not.toContainText("Can’t be read");

    await send.click();

    await expect(page).toHaveURL(DRAFT_URL);

    const [draft, upload] = await Promise.all([
      db.query.onboardingDrafts
        .findFirst({ orderBy: { createdAt: "desc" }, where: { prompt: words } })
        .then(foundRow),
      db.query.learnerSources
        .findFirst({ where: { origin: "upload", userId: user.id } })
        .then(foundRow),
    ]);

    expect(draft.sourceIds).toStrictEqual([upload.sourceId]);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

    await resumeReads();

    // The reading of "test on Friday" stores the intent with the card; here it's written for it.
    await db
      .update(tables.onboardingDrafts)
      .set({
        materialIntent: "exam",
        status: "understood",
        understanding: cellCycleCard({ draftId: draft.id, prompt: words }),
      })
      .where(eq(tables.onboardingDrafts.id, draft.id));

    await page.getByRole("button", { name: "Try again" }).click();

    const material = page.getByText("Your material", { exact: true });

    const edit = page.getByRole("button", { exact: true, name: "Edit" });

    await reachGoalOverview(page);

    await expect(page.getByRole("heading", { level: 1, name: "Cell cycle" })).toBeVisible();

    await edit.click();

    await expect(material).toBeVisible();

    await page.reload();
    await edit.click();

    await expect(material).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(/\/start\/[0-9a-f-]{36}(?:\?tailor=true)?$/u);

    const setup = page.url();
    await page.goBack();
    await page.getByRole("button", { name: "Back to What do you want to learn?" }).click();

    await expect(goalBox).toHaveValue(words);
    await expect(attached).toContainText(LONG_NOTES_TITLE);

    await send.click();
    await edit.click();

    await expect(material).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Done" }).click();
    await personalizeGoal(page);

    await expect(page).toHaveURL(setup);

    await page.goBack();

    await edit.click();

    await expect(material).toBeVisible();

    const goal = foundRow(
      await db.query.goals.findFirst({
        columns: { details: true, id: true },
        where: { onboardingDraftId: draft.id },
      }),
    );

    expect(goal.details).toMatchObject({ materialIntent: "exam" });

    await expect(
      db.query.goalSources.findFirst({ where: { goalId: goal.id, sourceId: upload.sourceId } }),
    ).resolves.toMatchObject({ origin: "upload" });
  });
});

test("a syllabus pasted in the Plan's box before its code arrives stays put, then opens Start as material, not as the goal", async ({
  userWithoutProgress: page,
}) => {
  const release = await holdScripts(page);

  await page.goto("/plan", { waitUntil: "domcontentloaded" });
  const field = page.getByRole("textbox", { name: "I want to" });
  await pasteInto(field, LONG_NOTES);
  await release();
  await expectHydrated(field);

  await expect(page).toHaveURL(/\/plan$/u);
  await expect(field).toHaveValue(LONG_NOTES);

  await page.getByRole("button", { name: "Build my plan" }).click();

  await expect(page).toHaveURL(/\/start$/u);
  await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);
  await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue("");
});

test("a syllabus pasted in the Plan's box and sent before its code arrives opens Start with it as material", async ({
  userWithoutProgress: page,
}) => {
  const release = await holdScripts(page);

  await page.goto("/plan", { waitUntil: "domcontentloaded" });
  await pasteInto(page.getByRole("textbox", { name: "I want to" }), LONG_NOTES);
  await page.getByRole("button", { name: "Build my plan" }).click();
  await release();

  await expect(page).toHaveURL(/\/start$/u);
  await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);
  await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue("");
});

test.describe("Material sent with the learner's words, or without any", () => {
  test("asks what the material is for when it goes without words, and sends the choice with it", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    await stopRuns({ page });
    await page.goto("/start");

    await pasteInto(page.getByRole("textbox", { name: "I want to" }), LONG_NOTES);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "What do you want to do?" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);

    await page.getByRole("radio", { name: /^Prepare for an exam/u }).click();

    await expect(page).toHaveURL(DRAFT_URL);

    const upload = foundRow(
      await db.query.learnerSources.findFirst({ where: { origin: "upload", userId: user.id } }),
    );

    await expect(
      db.query.onboardingDrafts
        .findFirst({ orderBy: { createdAt: "desc" }, where: { userId: user.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ materialIntent: "exam", sourceIds: [upload.sourceId] });
  });

  test("Back keeps a question the learner hasn't sent and the notes it is about", async ({
    userWithoutProgress: page,
  }) => {
    await page.goto("/start");
    const field = page.getByRole("textbox", { name: "I want to" });
    await pasteInto(field, LONG_NOTES);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: /^Ask questions/u }).click();
    await page.getByRole("textbox", { name: "Your question" }).fill("Why do cells divide?");

    const restored = page.waitForResponse(
      (response) =>
        response.url().endsWith("/v1/onboarding/material") &&
        response.request().method() === "PUT" &&
        response.request().postDataJSON().sourceIds.length > 0,
    );

    await page
      .getByRole("button", { exact: true, name: "Back to What do you want to learn?" })
      .click();

    await expect(field).toHaveValue("Why do cells divide?");

    const saved = await restored;

    expect(saved.ok()).toBe(true);

    await page.reload();

    await expect(field).toHaveValue("Why do cells divide?");
    await expect(page.getByText("How it works", { exact: true })).toBeHidden();
    await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);
  });

  test("asks the material a question sent with it, in the learner's own words", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const question = `what happens in the second checkpoint? ${uniqueTag()}`;
    const asked: string[] = [];

    await stopRuns({ page });

    await page.route("**/v1/material-questions", (route) => {
      asked.push(route.request().postData() ?? "");
      return route.fulfill({ json: { answer: "The cell checks its DNA.", citations: [] } });
    });

    await page.goto("/start");
    const goalBox = page.getByRole("textbox", { name: "I want to" });

    await goalBox.fill(question);
    await pasteInto(goalBox, LONG_NOTES);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page).toHaveURL(DRAFT_URL);

    await db
      .update(tables.onboardingDrafts)
      .set({
        status: "understood",
        understanding: { question: "The cell cycle checkpoints", status: "explain" },
      })
      .where(matching.onboardingDrafts({ prompt: question, userId: user.id }));

    await page.getByRole("button", { name: "Try again" }).click();

    await expect(page.getByText("The cell checks its DNA.")).toBeVisible();
    await expect(page.getByText("How it works", { exact: true })).toBeHidden();
    expect(asked).toHaveLength(1);
    expect(JSON.parse(asked[0] ?? "{}")).toMatchObject({ question });

    await page.reload();

    await expect(goalBox).toHaveValue("");
    await expect(page.getByRole("list", { name: "Your material" })).toBeHidden();
    expect(asked).toHaveLength(1);
  });
});
