import { randomUUID } from "node:crypto";
import { type Page, type Route } from "@playwright/test";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { type SourceReadState } from "@zoonk/db/enums";
import { holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { expect, test } from "./fixtures";
import { stopRuns } from "./generation-run";
import { asPersona } from "./learn-personas";
import { LONG_NOTES, LONG_NOTES_TITLE, pasteInto } from "./paste";

const PHOTO = "Cell cycle notes.jpg";
const NOTES = "Interphase: G1, S and G2.\n\nMitosis: prophase, metaphase, anaphase, telophase.";
const UNREADABLE_LINE = `We couldn’t read “${PHOTO}”. Try a sharper photo or paste the text.`;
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
  const source = foundRow(
    await db
      .insert(tables.sources)
      .values({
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
      })
      .returning(),
  );

  await db.insert(tables.learnerSources).values({ origin: "upload", sourceId: source.id, userId });

  return source;
}

/** A goal card read from "test on Friday" sent with the material. */
async function addUnderstoodDraft({ sourceIds, userId }: { sourceIds: string[]; userId: string }) {
  const prompt = "test on Friday";

  const draft = foundRow(
    await db
      .insert(tables.onboardingDrafts)
      .values({
        language: "en",
        materialIntent: "exam",
        prompt,
        sourceIds,
        status: "understood",
        timeZone: "UTC",
        userId,
      })
      .returning(),
  );

  await db
    .update(tables.onboardingDrafts)
    .set({
      understanding: {
        goals: [
          {
            draft: {
              details: {
                examSubjects: ["국어", "수학"],
                onboardingId: draft.id,
                subject: "the cell cycle",
              },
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
    })
    .where(eq(tables.onboardingDrafts.id, draft.id));

  return draft;
}

async function editGoal(page: Page) {
  const back = page.getByRole("button", { name: /^Back\b/u });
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
  const send = page.getByRole("button", { name: "Continue" });

  await goalBox.fill(words);
  await pasteInto(goalBox, LONG_NOTES);
  await send.click();

  await expect(send).toHaveAttribute("aria-busy", "true");

  return { finishAdding: () => resolve(null), words };
}

async function refuseFile(
  page: Page,
  period: "day" | "rolling30Days",
  release?: () => Promise<void>,
  picker?: string,
) {
  const signs: string[] = [];
  const availableAt = new Date(Date.now() + 86_400_000).toISOString();
  const limit = { availableAt, period, resource: "upload", tier: "free" };

  await page.route("**/v1/uploads/tokens", (route) => {
    signs.push(route.request().url());

    return route.fulfill({
      json: { error: { code: "USAGE_LIMIT_REACHED", details: { limit } } },
      status: 402,
    });
  });

  const file = { buffer: Buffer.from("%PDF-1.4"), mimeType: "application/pdf", name: "notes.pdf" };

  if (picker) {
    const chooser = page.waitForEvent("filechooser");
    await page.getByText(picker, { exact: true }).filter({ visible: true }).click();
    const selection = await chooser;
    await selection.setFiles(file);
  } else {
    await page.getByLabel("Add a file or a photo").setInputFiles(file);
  }

  await release?.();

  await expect(
    page.getByText(period === "day" ? "No more material today" : "You’ve used your uploads"),
  ).toBeVisible();

  await expect(page.getByText("We couldn’t add that", { exact: false })).toBeHidden();
  await expect(page.locator('[data-slot="uploads-left"]')).toHaveCount(0);

  await expect(
    page.getByLabel(picker ?? "Add a file or a photo").filter({ visible: true }),
  ).toHaveCount(0);

  expect(signs).toHaveLength(1);
}

test.describe("Material that's read after it's added", () => {
  test("a PDF at the daily limit is refused just once", async ({ userWithoutProgress: page }) => {
    const release = await holdScripts(page);

    await page.goto("/start", { waitUntil: "domcontentloaded" });
    await refuseFile(page, "day", release);
  });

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
    const field = page.getByRole("textbox", { name: "I want to" });

    await expect(field).toHaveValue(draft.prompt);

    await page.reload();

    await expect(page.getByRole("button", { name: `Remove ${PHOTO}` })).toBeVisible();
    await expect(field).toHaveValue(draft.prompt);

    await field.fill("");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: /^Ask questions/u }).click();

    await page.getByRole("textbox", { name: "Your question" }).fill("What happens in S?");
    await page.getByRole("button", { exact: true, name: "Ask" }).click();

    await expect(page.getByText("What happens in S?")).toBeVisible();
    await expect(page.getByText("Reading your material…")).toBeVisible();
    await expect.poll(() => refusals).toContain(409);

    read = true;

    await db
      .update(tables.sources)
      .set({ extractedText: NOTES, readState: "read" })
      .where(eq(tables.sources.id, photo.id));

    await expect(page.getByText("DNA is copied in S.")).toBeVisible();
    await expect(page.getByText("Reading your material…")).toBeHidden();
  });

  test("nothing tapped while the goal waits for its material changes what it goes with", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) => route.continue());
    const attached = page.getByRole("list", { name: "Your material" });

    // The words it went with can't change while it waits.
    await expect(page.getByRole("textbox", { name: "I want to" })).toHaveAttribute("readonly");
    await expect(page.getByRole("button", { name: "Understand quantum physics" })).toBeHidden();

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
      db.query.onboardingDrafts.findFirst({ where: { prompt: words } }).then(foundRow),
      db.query.learnerSources
        .findFirst({ where: { origin: "upload", userId: user.id } })
        .then(foundRow),
    ]);

    expect(draft.sourceIds).toEqual([upload.sourceId]);
  });

  test("a file recovers from a storage outage on the same claim, survives reload and stays removed", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const source = await addUpload({ extractedText: NOTES, readState: "read", userId: user.id });
    const uploads: string[] = [];
    const claims: string[] = [];
    const puts: string[] = [];

    await page.route("**/v1/uploads/tokens", (route) => {
      claims.push(route.request().postDataJSON().payload.pathname);

      return route.fulfill({
        json: {
          presignedUrlPayload: {
            delegationToken: `${btoa(JSON.stringify({ storeId: "store_sample" }))}.test`,
            params: {},
            signature: "test",
          },
          type: "blob.generate-presigned-url",
        },
      });
    });

    await page.route("https://vercel.com/api/blob/**", (route) => {
      const pathname = new URL(route.request().url()).searchParams.get("pathname") ?? "";
      puts.push(pathname);

      return puts.length === 1
        ? route.fulfill({ status: 503 })
        : route.fulfill({ json: { pathname } });
    });

    await page.route("**/v1/uploads", (route) => {
      uploads.push(route.request().url());

      return route.fulfill({
        json: { source: { id: source.id, readStatus: "readable", title: PHOTO } },
      });
    });

    await page.goto("/start");
    const field = page.getByRole("textbox", { name: "I want to" });
    await field.fill("test on Friday");
    const saved = page.waitForResponse("**/v1/onboarding/material");

    await page
      .getByLabel("Add a file or a photo")
      .setInputFiles({
        buffer: Buffer.from("synthetic photo"),
        mimeType: "image/jpeg",
        name: PHOTO,
      });

    const savedResponse = await saved;

    expect(savedResponse.ok()).toBe(true);

    await page.reload();

    await expect(field).toHaveValue("test on Friday");

    const remove = page.getByRole("button", { name: `Remove ${PHOTO}` });

    await expect(remove).toBeVisible();
    expect(uploads).toHaveLength(1);
    expect(puts).toStrictEqual([claims[0], claims[0]]);
    expect(claims).toStrictEqual(puts);

    const elsewhere = await page.context().newPage();
    await elsewhere.goto("/start");

    await expect(elsewhere.getByRole("button", { name: `Remove ${PHOTO}` })).toBeVisible();
    await expect(elsewhere.getByRole("textbox", { name: "I want to" })).toHaveValue("");

    await elsewhere.close();
    const removed = page.waitForResponse("**/v1/onboarding/material");
    await remove.click();
    const removedResponse = await removed;

    expect(removedResponse.ok()).toBe(true);

    await page.reload();

    await expect(remove).toBeHidden();
    await expect(field).toHaveValue("");
  });

  test("replaces unreadable material on the card and keeps the words and intent", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const source = await addUpload({ readState: "failed", userId: user.id });

    const kept = await addUpload({
      extractedText: "Week 1",
      readState: "read",
      title: "Syllabus.txt",
      userId: user.id,
    });

    const draft = await addUnderstoodDraft({ sourceIds: [source.id, kept.id], userId: user.id });
    await stopRuns({ page });
    const release = await holdScripts(page);
    await page.goto(`/start?draft=${draft.id}`, { waitUntil: "domcontentloaded" });

    await expect(page.getByText(/국어.*수학/u)).toBeVisible();

    await page.getByRole("button", { name: "Edit Your material" }).click();
    await release();

    const editor = page.getByRole("dialog", { name: "Your material" });

    await expect(editor.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(editor.getByText("Syllabus.txt")).toBeVisible();

    await editor.getByRole("textbox").fill(NOTES);
    await editor.getByRole("button", { name: "Save" }).click();

    await expect(page).not.toHaveURL(new RegExp(draft.id, "u"));

    const next = foundRow(
      await db.query.onboardingDrafts.findFirst({
        where: { id: { ne: draft.id }, userId: user.id },
      }),
    );

    expect(next.prompt).toBe(draft.prompt);
    expect(next.materialIntent).toBe("exam");
    expect(next.sourceIds).toHaveLength(2);
    expect(next.sourceIds).toContain(kept.id);
    expect(next.sourceIds).not.toContain(source.id);
  });

  test("material a goal's words name is added to it before it's planned", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const words = `learn what my notes say ${uniqueTag()}`;

    const [link, notes] = await Promise.all(
      ["Slides", "Notes"].map((title) =>
        addUpload({ extractedText: NOTES, title, userId: user.id }),
      ),
    );

    const resumeReads = await stopRuns({ page });

    await page.route("**/v1/uploads", (route) => {
      const source = route.request().postDataJSON().kind === "link" ? link : notes;
      return route.fulfill({ json: { source: { ...source, readStatus: "readable" } } });
    });

    await page.goto("/start");
    await page.getByRole("textbox", { name: "I want to" }).fill(words);
    await page.getByRole("textbox", { name: "I want to" }).press("Enter");

    const retry = page.getByRole("button", { name: "Try again" });

    await expect(retry).toBeVisible();

    await resumeReads();

    await db
      .update(tables.onboardingDrafts)
      .set({
        status: "understood",
        understanding: { choices: [], offersMaterial: true, question: "Which?", status: "unclear" },
      })
      .where(eq(tables.onboardingDrafts.prompt, words));

    await retry.click();
    const box = page.getByRole("textbox", { name: "Your material" });
    await pasteInto(box, "https://example.com");

    await expect(page.getByRole("button", { name: /^Remove/u })).toBeVisible();

    // Typed for as long as reading the page again takes, which would start this step over.
    await box.pressSequentially("Week 2: meiosis, and what its checkpoints stop.", { delay: 40 });
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect
      .poll(() =>
        db.query.onboardingDrafts
          .findFirst({ orderBy: { createdAt: "desc" }, where: { prompt: words } })
          .then((draft) => draft?.sourceIds),
      )
      .toStrictEqual([link?.id, notes?.id]);
  });

  test("material taken out of the box while the goal waits for it doesn't go with the goal", async ({
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) => route.continue());

    await page.getByRole("button", { name: /^Remove Interphase/u }).click();
    finishAdding();

    await expect(page).toHaveURL(DRAFT_URL);

    const draft = foundRow(await db.query.onboardingDrafts.findFirst({ where: { prompt: words } }));

    expect(draft.sourceIds).toStrictEqual([]);
  });

  test("a goal sent while its material fails to be added stays in the box to show why", async ({
    userWithoutProgress: page,
  }) => {
    const { finishAdding, words } = await sendWhileAdding(page, (route) =>
      route.fulfill({ json: {}, status: 503 }),
    );

    finishAdding();

    await expect(page.getByText("We couldn’t add that. Try again in a moment.")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue(words);
    await expect(page).toHaveURL(/\/start$/u);
  });

  for (const first of ["existing", "new"]) {
    test(`a pending link keeps its place when the ${first} link lands first`, async ({
      noProgressUser: user,
      userWithoutProgress: page,
    }) => {
      const previous = await addUpload({
        extractedText: NOTES,
        title: "Syllabus",
        userId: user.id,
      });

      const fresh = await addUpload({ extractedText: LONG_NOTES, title: "Notes", userId: user.id });
      const existing = Promise.withResolvers<Route>();
      const added = Promise.withResolvers<Route>();

      await page.route("**/v1/uploads", (route) => {
        const request =
          route.request().postDataJSON().url === "https://example.com/syllabus" ? existing : added;

        request.resolve(route);
      });

      await page.goto("/start");
      const box = page.getByRole("textbox", { name: "I want to" });
      await pasteInto(box, "https://example.com/syllabus");
      await pasteInto(box, "https://example.com/notes");
      const [reuse, upload] = await Promise.all([existing.promise, added.promise]);

      const finish = async (route: Route) => {
        const source = route === reuse ? previous : fresh;

        if (route === upload) {
          // A second device spent another upload between reads.
          await usageRecordsFixture({
            count: 2,
            countedAt: new Date(),
            kind: "upload",
            userId: user.id,
          });
        }

        await route.fulfill({
          json: { source: { id: source.id, readStatus: "readable", title: source.title } },
        });
      };

      const left = page.locator('[data-slot="uploads-left"]');
      const paperclip = page.getByLabel("Add a file or a photo");

      await expect(left).toHaveText("1 upload left");

      if (first === "existing") {
        await finish(reuse);

        await expect(left).toHaveText("2 uploads left");

        await finish(upload);
      } else {
        await finish(upload);

        await expect(page.getByText("No more material today")).toBeVisible();
        await expect(paperclip).toHaveCount(0);

        await finish(reuse);
      }

      await expect(page.getByRole("button", { name: "Remove Notes" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Remove Syllabus" })).toBeVisible();
      await expect(left).toHaveText("1 upload left");
      await expect(paperclip).toHaveCount(1);
    });
  }

  test("a lost response after registration leaves the last upload counted", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const limit = getFreePlanLimits().uploadsPerDay ?? 0;

    await usageRecordsFixture({
      count: limit - 2,
      countedAt: new Date(),
      kind: "upload",
      userId: user.id,
    });

    await page.goto("/start");

    await page.route("**/v1/uploads", async (route) => {
      // Another device took one slot and this request took the last before its response failed.
      await usageRecordsFixture({
        count: 2,
        countedAt: new Date(),
        kind: "upload",
        userId: user.id,
      });

      await route.fulfill({ json: {}, status: 503 });
    });

    await pasteInto(page.getByRole("textbox", { name: "I want to" }), "https://example.com/notes");

    await expect(page.getByText("We couldn’t add that. Try again in a moment.")).toBeVisible();
    await expect(page.getByText("No more material today")).toBeVisible();
    await expect(page.getByLabel("Add a file or a photo")).toHaveCount(0);
  });

  test("reusing material from an earlier visit leaves the last upload for a new link", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    const limit = getFreePlanLimits().uploadsPerDay ?? 0;
    const previous = await addUpload({ extractedText: NOTES, title: "Syllabus", userId: user.id });

    await usageRecordsFixture({
      count: limit - 1,
      countedAt: new Date(),
      kind: "upload",
      userId: user.id,
    });

    await page.goto("/start");

    await page.route("**/v1/uploads", async (route) => {
      const repeated = route.request().postDataJSON().url === "https://example.com/syllabus";

      const source = repeated
        ? previous
        : await addUpload({ extractedText: LONG_NOTES, title: "Notes", userId: user.id });

      if (!repeated) {
        await usageRecordsFixture({
          count: 1,
          countedAt: new Date(),
          kind: "upload",
          userId: user.id,
        });
      }

      await route.fulfill({
        json: { source: { id: source.id, readStatus: "readable", title: source.title } },
      });
    });

    const box = page.getByRole("textbox", { name: "I want to" });
    await pasteInto(box, "https://example.com/syllabus");

    await expect(page.getByRole("button", { name: "Remove Syllabus" })).toBeVisible();
    await expect(page.locator('[data-slot="uploads-left"]')).toHaveText("1 upload left");
    await expect(page.getByLabel("Add a file or a photo")).toHaveCount(1);

    await pasteInto(box, "https://example.com/notes");

    await expect(page.getByRole("button", { name: "Remove Notes" })).toBeVisible();
    await expect(page.getByText("No more material today")).toBeVisible();
    await expect(page.getByLabel("Add a file or a photo")).toHaveCount(0);
  });

  test("a failed link leaves the box and its upload is available for a retry after coming back to Start", async ({
    noProgressUser: user,
    userWithoutProgress: page,
  }) => {
    await page.goto("/start");
    await page.getByRole("link", { exact: true, name: "Level" }).click();

    await expect(page).toHaveURL(/\/level$/u);

    await page.goBack();
    await page.route("**/v1/uploads", (route) => route.fulfill({ json: {}, status: 503 }));

    const goalBox = page.getByRole("textbox", { name: "I want to" });
    await pasteInto(goalBox, "https://example.com/syllabus");

    await expect(page.getByText("We couldn’t add that. Try again in a moment.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Your material" })).toBeHidden();

    const source = await addUpload({ extractedText: NOTES, title: "Syllabus", userId: user.id });

    await page.route("**/v1/uploads", async (route) => {
      await usageRecordsFixture({
        count: 1,
        countedAt: new Date(),
        kind: "upload",
        userId: user.id,
      });

      await route.fulfill({
        json: { source: { id: source.id, readStatus: "readable", title: source.title } },
      });
    });

    await pasteInto(goalBox, "https://example.com/syllabus");

    await expect(page.getByRole("button", { name: "Remove Syllabus" })).toBeVisible();
    await expect(page.locator('[data-slot="uploads-left"]')).toHaveText("2 uploads left");
  });

  for (const timing of ["while adding", "as the upload finishes"]) {
    test(`leaving ${timing} cancels the waiting goal even after Back`, async ({
      userWithoutProgress: page,
    }) => {
      const { finishAdding, words } = await sendWhileAdding(page, (route) => route.continue());

      const actions: string[] = [];

      page.on("request", (request) => {
        if (request.headers()["next-action"]) {
          actions.push(request.url());
        }
      });

      const level = page.getByRole("link", { exact: true, name: "Level" });

      if (timing === "while adding") {
        await level.click();
      } else {
        // Queue the click behind the upload's promise handlers and ahead of React's next render.
        await level.evaluate((link) => {
          if (!(link instanceof HTMLAnchorElement)) {
            throw new TypeError("Expected the Level link");
          }

          // oxlint-disable-next-line typescript/unbound-method -- Called with the response as `this`.
          const parse = Response.prototype.json;

          Response.prototype.json = async function json() {
            const body: unknown = await parse.call(this);

            if (this.url.endsWith("/v1/uploads")) {
              Response.prototype.json = parse;
              const channel = new MessageChannel();

              channel.port1.addEventListener("message", () => {
                link.click();
                channel.port1.close();
              });

              channel.port1.start();
              channel.port2.postMessage(null);
            }

            return body;
          };
        });
      }

      finishAdding();

      await expect(page).toHaveURL(/\/level$/u);

      await page.goBack();

      await expect(page.getByRole("list", { name: "Your material" })).toBeVisible();

      const send = page.getByRole("button", { name: "Continue" });

      await expect(send).toBeEnabled();
      await expect(send).not.toHaveAttribute("aria-busy", "true");
      await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue(words);
      await expect(page).toHaveURL(/\/start$/u);
      expect(actions).toEqual([]);

      await expect(
        db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.prompt, words)),
      ).resolves.toBe(0);
    });
  }
});

async function openUploads(page: Page) {
  await page.goto("/today");
  const field = page.getByRole("textbox", { name: "Your material" });
  const open = page.getByRole("button", { exact: true, name: "Upload" });

  await expect(field.or(open).first()).toBeVisible();

  if (!(await field.isVisible())) {
    await open.click();
  }

  return field;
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
  test("a PDF for an existing goal shows the rolling upload limit", async ({ browser }) => {
    await asPersona(browser, { persona: "stocks" }, async ({ page, user }) => {
      await db
        .update(tables.goals)
        .set({ researchUploadReason: "noOfficialSource" })
        .where(eq(tables.goals.id, user.goalId));

      await openUploads(page);

      await expect(page.getByLabel("Upload a document").filter({ visible: true })).toBeEnabled();

      await refuseFile(page, "rolling30Days", undefined, "Upload a document");

      const field = page.getByRole("textbox", { name: "Your material" });

      await expect(field).toHaveAttribute("placeholder", "Your text");

      await field.fill("");
      await pasteInto(field, LONG_NOTES);

      await expect(page.getByRole("button", { exact: true, name: "Send" })).toBeEnabled();
      await expect(page.getByText("You’ve used your uploads")).toBeVisible();
    });
  });

  test("keeps notes typed before the page's code arrives and sends them", async ({ browser }) => {
    await asPersona(browser, { persona: "stocks" }, async ({ page, user }) => {
      await db
        .update(tables.goals)
        .set({ researchUploadReason: "noOfficialSource" })
        .where(eq(tables.goals.id, user.goalId));

      const notes = await addUpload({ readState: "read", userId: user.id });
      const answers = await attachAs(page, { id: notes.id, readStatus: "readable" });
      const release = await holdScripts(page);

      await page.goto("/today", { waitUntil: "domcontentloaded" });
      await page.getByRole("textbox", { name: "Your material" }).fill("My notes");
      await release();
      await page.getByRole("button", { exact: true, name: "Send" }).click();

      await expect.poll(() => answers.length).toBe(1);
    });
  });

  test("doesn't answer with an upload that has nothing to read", async ({ browser }) => {
    await asPersona(browser, { persona: "stocks" }, async ({ page, user }) => {
      await db
        .update(tables.goals)
        .set({ researchUploadReason: "noOfficialSource" })
        .where(eq(tables.goals.id, user.goalId));

      const photo = await addUpload({ readState: "read", userId: user.id });
      const answers = await attachAs(page, { id: photo.id, readStatus: "unreadable" });

      await page.setViewportSize({ height: 844, width: 390 });
      const field = await openUploads(page);
      await field.fill("My notes");
      await page.getByRole("button", { exact: true, name: "Send" }).click();

      await expect(page.getByText(UNREADABLE_LINE).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByLabel("Upload a document").filter({ visible: true })).toBeEnabled();
      expect(answers).toHaveLength(0);

      await page.getByRole("button", { exact: true, name: "Close" }).click();

      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText(UNREADABLE_LINE).filter({ visible: true })).toBeVisible();
    });
  });
});
