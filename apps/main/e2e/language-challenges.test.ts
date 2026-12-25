import { type Page, type Request } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { expect, test } from "./fixtures";
import { createLanguageChallenge } from "./language-challenge-fixtures";
import { answerLiveCalls } from "./live-peer";
import { openAs } from "./study-flow";

test("a finished unit call reopens its result after the subscription ends", async ({ browser }) => {
  const { block, user } = await createLanguageChallenge({ plus: true });
  const page = await openAs(browser, user);
  await answerLiveCalls(page, "answers");

  await page.goto(`/checkpoint/${block.id}`);

  await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

  await expect(
    db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
  ).resolves.toBe(0);

  await expect(db.$count(tables.aiCalls, eq(tables.aiCalls.userId, user.id))).resolves.toBe(0);

  await expect(
    db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
  ).resolves.toBe(0);

  await page.reload();

  await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

  await expect(
    db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
  ).resolves.toBe(0);

  await page.getByRole("button", { name: "Call Linda" }).click();

  await expect(
    page.getByRole("log", { name: "Conversation" }).getByText(RENTING_SCENARIO.openingLine),
  ).toBeVisible();

  await expect(
    db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
  ).resolves.toBe(1);

  await page.getByRole("button", { exact: true, name: "End" }).click();

  await expect(page.getByRole("heading", { name: "Call ended" })).toBeVisible();
  await expect(page.getByText(RENTING_SCENARIO.title, { exact: true })).toBeVisible();

  await expect(
    db.query.languageConversations.findFirst({ where: { studyBlockId: block.id } }).then(foundRow),
  ).resolves.toMatchObject({ kind: "checkpoint", status: "completed" });

  await expect(
    db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
  ).resolves.toMatchObject({ status: "completed" });

  await db
    .update(tables.subscriptions)
    .set({ status: "canceled" })
    .where(eq(tables.subscriptions.referenceId, user.id));

  await page.goto(`/checkpoint/${block.id}`);

  await expect(page).toHaveURL(/\/conversation\//u);
  await expect(page.getByRole("heading", { name: "Call ended" })).toBeVisible();

  await page.context().close();
});

test("leaving cancels a checkpoint Start resolved after returning", async ({ browser }) => {
  const { block, user } = await createLanguageChallenge({ plus: true });
  const page = await openAs(browser, user);
  await answerLiveCalls(page, "answers");
  await watchMicrophone(page);
  await page.goto(`/checkpoint/${block.id}`);

  await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

  const held = Promise.withResolvers<Request>();
  const release = Promise.withResolvers<null>();
  const delivered = Promise.withResolvers<null>();
  const secondStart = Promise.withResolvers<null>();
  const requests = { starts: 0 };

  await page.route(`**/checkpoint/${block.id}`, async (route) => {
    if (route.request().method() !== "POST" || !route.request().postData()?.includes(block.id)) {
      await route.continue();
      return;
    }

    requests.starts += 1;

    if (requests.starts !== 1) {
      secondStart.resolve(null);
      await route.continue();
      return;
    }

    const response = await route.fetch();
    held.resolve(route.request());
    await release.promise;

    try {
      await route.fulfill({ response });
    } finally {
      delivered.resolve(null);
    }
  });

  try {
    await page.getByRole("button", { name: "Call Linda" }).click();
    await held.promise;
    await page.getByRole("link", { name: "Leave" }).click();

    await expect(page).toHaveURL(/\/today$/u);

    await expect
      .poll(() => microphoneRequests(page))
      .toStrictEqual([{ active: true, tracks: ["ended"] }]);

    await page.goBack();

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

    release.resolve(null);
    await delivered.promise;

    const heldStart = await held.promise;
    const answer = await heldStart.response();

    expect(answer, "the held start's answer reached the page").not.toBeNull();

    await answer?.body().catch(() => null);

    await expect(page).toHaveURL(new RegExp(`/checkpoint/${block.id}$`, "u"));

    await expect(page.getByRole("log", { name: "Conversation" })).toBeHidden();

    await expect(microphoneRequests(page)).resolves.toStrictEqual([
      { active: true, tracks: ["ended"] },
    ]);

    await expect(
      db.$count(tables.liveCallConnections, eq(tables.liveCallConnections.userId, user.id)),
    ).resolves.toBe(0);

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

    await page.getByRole("button", { name: "Call Linda" }).click();
    await secondStart.promise;

    expect(requests.starts).toBe(2);

    await expect(
      page.getByRole("log", { name: "Conversation" }).getByText(RENTING_SCENARIO.openingLine),
    ).toBeVisible();

    await expect(microphoneRequests(page)).resolves.toStrictEqual([
      { active: true, tracks: ["ended"] },
      { active: true, tracks: ["live"] },
    ]);
  } finally {
    release.resolve(null);
    await page.context().close();
  }
});

async function watchMicrophone(page: Page) {
  await page.addInitScript(() => {
    const requests: { active: boolean; stream: MediaStream }[] = [];

    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: () => {
        const active = navigator.userActivation.isActive;
        const context = new AudioContext();
        const silence = context.createConstantSource();
        const output = context.createMediaStreamDestination();
        silence.connect(output);
        silence.start();
        requests.push({ active, stream: output.stream });
        return Promise.resolve(output.stream);
      },
    });

    const read = () =>
      requests.map(({ active, stream }) => ({
        active,
        tracks: stream.getAudioTracks().map((track) => track.readyState),
      }));

    Object.assign(globalThis, { e2eMicrophoneRequests: read });
  });
}

async function microphoneRequests(page: Page) {
  return page.evaluate(() => {
    const read: unknown = Reflect.get(globalThis, "e2eMicrophoneRequests");

    const guard = {
      isRead(value: unknown): value is () => unknown {
        return typeof value === "function";
      },
    };

    if (!guard.isRead(read)) {
      throw new TypeError("Missing watched microphone");
    }

    return read();
  });
}
