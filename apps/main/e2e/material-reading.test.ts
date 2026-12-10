import { randomUUID } from "node:crypto";
import { type Page, type Route } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { type SourceReadState } from "@zoonk/db/enums";
import { holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { expect, test } from "./fixtures";
import { stopRuns } from "./generation-run";
import { asPersona } from "./learn-personas";
import { LONG_NOTES, LONG_NOTES_TITLE, pasteInto } from "./paste";

const PHOTO = "Cell cycle notes.jpg";
const NOTES = "Interphase: G1, S and G2.\n\nMitosis: prophase, metaphase, anaphase, telophase.";
const UNREADABLE_LINE = `We couldn't read “${PHOTO}”. Try a sharper photo or paste the text.`;
const DRAFT_URL = /\/start\?draft=[0-9a-f-]{36}$/u;

async function addUpload({
  extractedText = null,
  readState = null,
  title = PHOTO,
  userId,
}: {
  extractedText?: string | null;
  readState?: SourceReadState | null;
  title?: string;
  userId: string;
}) {
  const source = await prisma.source.create({
    data: {
      contentHash: randomUUID(),
      extractedText,
      fetchedAt: new Date(),
      identityKey: `upload:${randomUUID()}`,
      kind: "upload",
      language: "en",
      mimeType: title.endsWith(".jpg") ? "image/jpeg" : "text/plain",
      ownerId: userId,
      readState,
      title,
      visibility: "private",
    },
  });

  await prisma.learnerSource.create({ data: { origin: "upload", sourceId: source.id, userId } });

  return source;
}

/** A goal card read from "test on Friday" sent with the material. */
async function addUnderstoodDraft({ sourceIds, userId }: { sourceIds: string[]; userId: string }) {
  const prompt = "test on Friday";

  const draft = await prisma.onboardingDraft.create({
    data: {
      language: "en",
      materialIntent: "exam",
      prompt,
      sourceIds,
      status: "understood",
      timeZone: "UTC",
      userId,
    },
  });

  await prisma.onboardingDraft.update({
    data: {
      understanding: {
        goals: [
          {
            draft: {
              details: { onboardingId: draft.id, subject: "the cell cycle" },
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
      },
    },
    where: { id: draft.id },
  });

  return draft;
}

async function editGoal(page: Page) {
  const back = page.getByRole("button", { exact: true, name: "Back" });
  await back.click();
}

/** Pastes notes on Start and sends a goal, which waits while they're added, until `finishAdding`. */
async function sendWhileAdding(page: Page, answer: (route: Route) => Promise<void>) {
  const words = `test on Friday ${uniqueTag()}`;
  const { promise: added, resolve } = Promise.withResolvers<null>();

  await stopRuns({ page });

  await page.route("**/v1/uploads", async (route) => {
    await added;
    await answer(route);
  });

  await page.goto("/start");

  const goalBox = page.getByRole("textbox", { name: "I want to" });
  const send = page.getByRole("button", { name: "Build my plan" });

  await goalBox.fill(words);
  await pasteInto(goalBox, LONG_NOTES);
  await send.click();

  await expect(send).toHaveAttribute("aria-busy", "true");

  return { finishAdding: () => resolve(null), words };
}

test.describe("Material that's read after it's added", () => {
  test("a question sent while the material is read waits for it, then gets its answer", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const photo = await addUpload({ readState: "owed", userId: user.id });
    const draft = await addUnderstoodDraft({ sourceIds: [photo.id], userId: user.id });
    const refusals: number[] = [];
    let read = false;

    // Real answers while it's read (refused before anything is counted); a faked one after.
    await page.route("**/v1/material-questions", (route) =>
      read
        ? route.fulfill({ json: { answer: "DNA is copied in S.", citations: [] } })
        : route.continue(),
    );

    page.on("response", (response) => {
      if (response.url().endsWith("/v1/material-questions")) {
        refusals.push(response.status());
      }
    });

    await page.goto(`/start?draft=${draft.id}`);
    await editGoal(page);
    await page.getByRole("textbox", { name: "I want to" }).fill("");
    await page.getByRole("button", { name: "Build my plan" }).click();
    await page.getByRole("radio", { name: /^Ask questions/u }).click();

    await page.getByRole("textbox", { name: "Your question" }).fill("What happens in S?");
    await page.getByRole("button", { exact: true, name: "Ask" }).click();

    await expect(page.getByText("What happens in S?")).toBeVisible();
    await expect(page.getByText("Reading your material…")).toBeVisible();
    await expect.poll(() => refusals).toContain(409);

    read = true;

    await prisma.source.update({
      data: { extractedText: NOTES, readState: "read" },
      where: { id: photo.id },
    });

    await expect(page.getByText("DNA is copied in S.")).toBeVisible();
    await expect(page.getByText("Reading your material…")).toBeHidden();
  });

  test("a goal sent while its material is still being added waits for it and goes with it", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) => route.continue());

    // The words it went with can't change while it waits.
    await expect(page.getByRole("textbox", { name: "I want to" })).toHaveAttribute("readonly");

    finishAdding();

    await expect(page).toHaveURL(DRAFT_URL);

    const [draft, upload] = await Promise.all([
      prisma.onboardingDraft.findFirstOrThrow({ where: { prompt: words } }),
      prisma.learnerSource.findFirstOrThrow({ where: { origin: "upload", userId: user.id } }),
    ]);

    expect(draft.sourceIds).toEqual([upload.sourceId]);
  });

  test("nothing tapped while the goal waits for its material changes what it goes with", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) => route.continue());
    const attached = page.getByRole("list", { name: "Your material" });

    await expect(page.getByRole("button", { name: "Understand quantum physics" })).toBeDisabled();

    await attached.getByRole("button", { exact: true, name: LONG_NOTES_TITLE }).click();

    const sheet = page.getByRole("dialog", { name: "Your text" });

    await expect(sheet.getByRole("button", { name: "Remove" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Put back in the box" })).toBeHidden();

    await sheet.getByRole("button", { exact: true, name: "Close" }).click();
    await page.getByRole("textbox", { name: "I want to" }).press("ControlOrMeta+z");

    await expect(
      attached.getByRole("button", { exact: true, name: LONG_NOTES_TITLE }),
    ).toBeVisible();

    finishAdding();

    await expect(page).toHaveURL(DRAFT_URL);

    const [draft, upload] = await Promise.all([
      prisma.onboardingDraft.findFirstOrThrow({ where: { prompt: words } }),
      prisma.learnerSource.findFirstOrThrow({ where: { origin: "upload", userId: user.id } }),
    ]);

    expect(draft.sourceIds).toEqual([upload.sourceId]);
  });

  test("an example sent while material is being added shows in the box as it waits", async ({
    userWithoutProgress: page,
  }) => {
    const { promise: added, resolve: finishAdding } = Promise.withResolvers<null>();
    await stopRuns({ page });

    await page.route("**/v1/uploads", async (route) => {
      await added;
      await route.continue();
    });

    await page.goto("/start");

    const goalBox = page.getByRole("textbox", { name: "I want to" });
    const example = "Understand quantum physics";

    await goalBox.fill(`test on Friday ${uniqueTag()}`);
    await pasteInto(goalBox, LONG_NOTES);
    await page.getByRole("button", { name: example }).click();

    await expect(goalBox).toHaveValue(example);
    await expect(goalBox).toHaveAttribute("readonly");

    finishAdding(null);

    await expect(page).toHaveURL(DRAFT_URL);

    const draftId = new URL(page.url()).searchParams.get("draft") ?? "";
    const draft = await prisma.onboardingDraft.findUniqueOrThrow({ where: { id: draftId } });

    expect(draft.prompt).toBe(example);
  });

  test("material taken out of the box while the goal waits for it doesn't go with the goal", async ({
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) => route.continue());

    await page.getByRole("button", { name: /^Remove Interphase/u }).click();
    finishAdding();

    await expect(page).toHaveURL(DRAFT_URL);

    const draft = await prisma.onboardingDraft.findFirstOrThrow({ where: { prompt: words } });

    expect(draft.sourceIds).toStrictEqual([]);
  });

  test("a goal sent while its material fails to be added stays in the box to show why", async ({
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) =>
      route.fulfill({ json: {}, status: 503 }),
    );

    finishAdding();

    await expect(page.getByText("We couldn't add that. Try again in a moment.")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue(words);
    await expect(page).toHaveURL(/\/start$/u);
  });

  test("a link that can't be added after the learner left Start and came back leaves the box", async ({
    userWithoutProgress: page,
  }) => {
    await page.goto("/start");
    await page.getByRole("link", { exact: true, name: "Level" }).click();

    await expect(page).toHaveURL(/\/level$/u);

    await page.goBack();
    await page.route("**/v1/uploads", (route) => route.fulfill({ json: {}, status: 503 }));

    const goalBox = page.getByRole("textbox", { name: "I want to" });
    await pasteInto(goalBox, "https://example.com/syllabus");

    await expect(page.getByText("We couldn't add that. Try again in a moment.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Your material" })).toBeHidden();
  });

  test("a goal sent while its material is being added isn't sent once the learner leaves and comes back", async ({
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) => route.continue());

    // Leaving waits for the material: the navigation's transition ends with the add's.
    await page.getByRole("link", { exact: true, name: "Level" }).click();
    finishAdding();

    await expect(page).toHaveURL(/\/level$/u);

    const actions: string[] = [];

    page.on("request", (request) => {
      if (request.headers()["next-action"]) {
        actions.push(request.url());
      }
    });

    await page.goBack();

    await expect(page.getByRole("list", { name: "Your material" })).toBeVisible();

    const send = page.getByRole("button", { name: "Build my plan" });

    await expect(send).toBeEnabled();
    await expect(send).not.toHaveAttribute("aria-busy", "true");
    await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue(words);
    await expect(page).toHaveURL(/\/start$/u);
    expect(actions).toEqual([]);
    await expect(prisma.onboardingDraft.count({ where: { prompt: words } })).resolves.toBe(0);
  });
});

async function openUploads(page: Page) {
  await page.goto("/today");
  await pasteNotes(page);
}

async function pasteNotes(page: Page) {
  const upload = page.getByRole("button", { name: "Upload a document" });
  const open = page.getByRole("button", { exact: true, name: "Upload" });

  await expect(upload.or(open).first()).toBeVisible();

  if (!(await upload.isVisible())) {
    await open.click();
  }

  await page.getByRole("textbox", { name: "Your material" }).fill("My notes");
}

/** The upload and the answer are faked, so the card follows a seeded source; its reads are real. */
async function attachAs(page: Page, source: { id: string; readStatus: string }) {
  const answers: string[] = [];

  await page.route("**/v1/uploads", (route) =>
    route.fulfill({ json: { source: { ...source, title: PHOTO } }, status: 201 }),
  );

  await page.route("**/v1/research", (route) => {
    answers.push(route.request().postData() ?? "");
    return route.fulfill({ json: {}, status: 202 });
  });

  return answers;
}

test.describe("Today's upload request with material that's read after it's added", () => {
  test("keeps notes typed before the page's code arrives and sends them", async ({ browser }) => {
    await asPersona(browser, { persona: "stocks" }, async ({ page, user }) => {
      await prisma.goal.update({
        data: { researchUploadReason: "noOfficialSource" },
        where: { id: user.goalId },
      });

      const notes = await addUpload({ readState: "read", userId: user.id });
      const answers = await attachAs(page, { id: notes.id, readStatus: "readable" });
      const release = await holdScripts(page);

      await page.goto("/today", { waitUntil: "domcontentloaded" });
      await page.getByRole("textbox", { name: "Your material" }).fill("My notes");
      await release();
      await page.getByRole("button", { name: "Upload a document" }).click();

      await expect.poll(() => answers.length).toBe(1);
    });
  });

  test("doesn't answer with an upload that has nothing to read", async ({ browser }) => {
    await asPersona(browser, { persona: "stocks" }, async ({ page, user }) => {
      await prisma.goal.update({
        data: { researchUploadReason: "noOfficialSource" },
        where: { id: user.goalId },
      });

      const photo = await addUpload({ readState: "read", userId: user.id });
      const answers = await attachAs(page, { id: photo.id, readStatus: "unreadable" });

      await openUploads(page);
      await page.getByRole("button", { name: "Upload a document" }).click();

      await expect(page.getByText(UNREADABLE_LINE).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByRole("button", { name: "Upload a document" })).toBeVisible();
      expect(answers).toHaveLength(0);
    });
  });
});
