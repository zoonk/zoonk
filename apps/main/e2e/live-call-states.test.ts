import { setTimeout } from "node:timers/promises";
import { type Page } from "@playwright/test";
import { type Filter, db, desc, eq, foundRow, matching, tables } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { expect, test } from "./fixtures";
import { createLanguageLearner } from "./language-learner";
import { CHARACTER_REPLY, CHARACTER_RESUME, answerLiveCalls } from "./live-peer";
import { openAs } from "./study-flow";

type Learner = Awaited<ReturnType<typeof createLanguageLearner>>;

function createCall(learner: Learner) {
  return db
    .insert(tables.languageConversations)
    .values({
      chapterId: learner.renting.id,
      goalId: learner.goal.id,
      kind: "practice",
      language: "pt",
      level: "A2",
      liveModel: "google/gemini-live-1",
      minutes: 1,
      scenario: RENTING_SCENARIO,
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId: learner.user.id,
    })
    .returning()
    .then(foundRow);
}

function connectionFor(conversationId: string) {
  return db.query.liveCallConnections
    .findFirst({ orderBy: (row) => [desc(row.createdAt), desc(row.id)], where: { conversationId } })
    .then(foundRow);
}

/** What the provider says from now on when our server checks how this call stands. */
async function answerChecks({
  page,
  sessionId,
  standing,
}: {
  page: Page;
  sessionId: string | null;
  standing: "ended" | "error" | "held";
}) {
  const bridge = process.env.LIVE_CALL_TEST_PROVIDER_URL;

  const response = await page.request.post(`${bridge}/sessions/${sessionId}/control/standing`, {
    data: { standing },
  });

  expect(response.ok()).toBe(true);
}

async function startCall({ conversationId, page }: { conversationId: string; page: Page }) {
  await page.goto(`/conversation/${conversationId}`);
  await page.getByRole("button", { name: "Call Linda" }).click();
  await expectLive(page);
  return connectionFor(conversationId);
}

async function expectLive(page: Page) {
  await expect(
    page.getByRole("log", { name: "Conversation" }).getByText(RENTING_SCENARIO.openingLine),
  ).toBeVisible();
}

async function typeReply(page: Page, reply: string) {
  await page.getByRole("textbox", { name: "Type your reply" }).fill(reply);
  await page.getByRole("button", { exact: true, name: "Send" }).click();

  await expect(
    page.getByRole("log", { name: "Conversation" }).getByText(CHARACTER_REPLY),
  ).toBeVisible();
}

const TYPED_EXCHANGE = [
  { speaker: "character", text: RENTING_SCENARIO.openingLine },
  { speaker: "learner", text: "Is it still free?" },
  { speaker: "character", text: CHARACTER_REPLY },
];

type CallRequests = {
  complete: { connectionId: string | null; turns: unknown }[];
  end: string[];
  offers: number;
};

function observeCall({ conversationId, page }: { conversationId: string; page: Page }) {
  const requests: CallRequests = { complete: [], end: [], offers: 0 };

  page.on("request", (request) => {
    if (request.method() !== "POST") {
      return;
    }

    if (request.url().includes(`/conversation/${conversationId}/live-session/`)) {
      requests.offers += 1;
      return;
    }

    const args: unknown = request.headers()["next-action"]
      ? JSON.parse(request.postData() ?? "null")
      : null;

    if (!Array.isArray(args) || args[0] !== conversationId) {
      return;
    }

    const input: unknown = args[1];

    if (typeof input === "string") {
      requests.end.push(input);
    }

    // An objective check names the connection and its turns too, without the time spoken.
    if (isJsonObject(input) && "spokenSeconds" in input) {
      requests.complete.push({
        connectionId: getString(input, "connectionId"),
        turns: input.turns,
      });
    }
  });

  return requests;
}

async function expectSaved(conversationId: string) {
  // E2E blocks the review model, so it's retried a few times before the call saves without feedback.
  await expect
    .poll(() => db.query.languageConversations.findFirst({ where: { id: conversationId } }), {
      timeout: 20_000,
    })
    .toMatchObject({ status: "completed" });
}

async function holdMicrophone(page: Page) {
  await page.addInitScript(() => {
    const held = {
      contexts: [] as AudioContext[],
      pending: [] as ((stream: MediaStream) => void)[],
      streams: [] as MediaStream[],
      token: crypto.randomUUID(),
    };

    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: () =>
        new Promise<MediaStream>((resolve) => {
          held.pending.push(resolve);
        }),
    });

    const release = async () => {
      const context = new AudioContext();
      const source = context.createConstantSource();
      const output = context.createMediaStreamDestination();
      source.offset.value = 0;
      source.connect(output);
      source.start();
      held.contexts.push(context);
      held.streams.push(output.stream);
      await context.resume();

      for (const resolve of held.pending.splice(0)) {
        resolve(output.stream);
      }
    };

    const snapshot = () => ({
      pending: held.pending.length,
      token: held.token,
      tracks: held.streams.flatMap((stream) =>
        stream.getAudioTracks().map((track) => track.readyState),
      ),
    });

    Object.assign(globalThis, { e2eHeldMicrophone: snapshot, e2eReleaseMicrophone: release });
  });
}

async function microphoneSnapshot(page: Page) {
  return page.evaluate(() => {
    const read: unknown = Reflect.get(globalThis, "e2eHeldMicrophone");

    const guard = {
      isRead(value: unknown): value is () => unknown {
        return typeof value === "function";
      },
    };

    if (!guard.isRead(read)) {
      throw new TypeError("Missing held platform microphone");
    }

    return read();
  });
}

async function releaseMicrophone(page: Page) {
  await page.evaluate(async () => {
    const release: unknown = Reflect.get(globalThis, "e2eReleaseMicrophone");

    const guard = {
      isRelease(value: unknown): value is () => Promise<void> {
        return typeof value === "function";
      },
    };

    if (!guard.isRelease(release)) {
      throw new TypeError("Missing held microphone release");
    }

    await release();
  });
}

async function openUnitCall({ learner, page }: { learner: Learner; page: Page }) {
  await page.goto(`/content/units/${learner.renting.id}`);
  const practice = page.getByRole("link", { name: "Practice a conversation" });
  await expectHydrated(practice);
  await practice.click();
  await page.getByText("1 min", { exact: true }).click();

  await expect(page.getByRole("radio", { exact: true, name: "1 min" })).toBeChecked();

  return page.url();
}

async function leaveAndReturn({
  url,
  learner,
  page,
}: {
  url: string;
  learner: Learner;
  page: Page;
}) {
  await page.goBack();

  await expect(page).toHaveURL(new RegExp(`/content/units/${learner.renting.id}$`, "u"));
  await expect(page.getByRole("link", { name: "Practice a conversation" })).toBeVisible();

  await page.goForward();

  await expect(page).toHaveURL(url);
}

test.describe("Live call states", () => {
  test("a microphone allowed after Activity hide and return starts no call", async ({
    browser,
  }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const page = await openAs(browser, learner.user);

    await holdMicrophone(page);
    await answerLiveCalls(page, "answers");
    const url = await openUnitCall({ learner, page });
    await page.getByRole("button", { name: "Call Linda" }).click();

    await expect.poll(() => microphoneSnapshot(page)).toMatchObject({ pending: 1 });

    const token = getString(await microphoneSnapshot(page), "token");

    expect(token).toBeTruthy();

    await leaveAndReturn({ learner, page, url });

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeEnabled();
    expect(getString(await microphoneSnapshot(page), "token")).toBe(token);

    await releaseMicrophone(page);

    await expect
      .poll(() => microphoneSnapshot(page))
      .toMatchObject({ pending: 0, tracks: ["ended"] });

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeEnabled();

    const where = { userId: learner.user.id } satisfies Filter<"languageConversations">;

    expect(
      await db.$count(tables.languageConversations, matching.languageConversations(where)),
    ).toBe(0);

    expect(await db.$count(tables.liveCallConnections, matching.liveCallConnections(where))).toBe(
      0,
    );

    await page.context().close();
  });

  test("a call held in another conversation refuses the new one until it ends, then Try again connects", async ({
    browser,
  }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const [first, second] = await Promise.all([createCall(learner), createCall(learner)]);
    const page = await openAs(browser, learner.user);
    const newTab = await page.context().newPage();

    await Promise.all([answerLiveCalls(page, "answers"), answerLiveCalls(newTab, "answers")]);
    const { id, providerSessionId } = await startCall({ conversationId: first.id, page });
    await answerChecks({ page, sessionId: providerSessionId, standing: "held" });

    await newTab.goto(`/conversation/${second.id}`);
    await newTab.getByRole("button", { name: "Call Linda" }).click();

    await expect(newTab.getByText("You’re in another call")).toBeVisible();

    await expect(
      db.query.liveCallConnections.findMany({ where: { userId: learner.user.id } }),
    ).resolves.toMatchObject([{ id, state: "live" }]);

    await answerChecks({ page, sessionId: providerSessionId, standing: "ended" });
    await newTab.getByRole("button", { exact: true, name: "Try again" }).click();

    await expectLive(newTab);

    await page.context().close();
  });

  test("a call Gemini Live can't start goes on with GPT-Live, with nothing for the learner to do", async ({
    browser,
  }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const call = await createCall(learner);
    const page = await openAs(browser, learner.user);
    const requests = observeCall({ conversationId: call.id, page });

    await answerLiveCalls(page, "fallback");
    const { id, liveModel } = await startCall({ conversationId: call.id, page });

    expect(liveModel).toMatch(/^openai\//u);
    expect(requests.offers).toBe(1);

    await typeReply(page, "Is it still free?");
    await page.getByRole("button", { exact: true, name: "End" }).click();

    await expectSaved(call.id);

    expect(requests.complete).toStrictEqual([{ connectionId: id, turns: TYPED_EXCHANGE }]);

    await expect(connectionFor(call.id)).resolves.toMatchObject({
      endReason: "learner",
      state: "ended",
    });

    await page.context().close();
  });

  test("a call whose end the provider can't confirm still saves, with what was said", async ({
    browser,
  }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const call = await createCall(learner);
    const page = await openAs(browser, learner.user);
    const requests = observeCall({ conversationId: call.id, page });

    await answerLiveCalls(page, "answers");
    const { id, providerSessionId } = await startCall({ conversationId: call.id, page });
    await typeReply(page, "Is it still free?");
    await answerChecks({ page, sessionId: providerSessionId, standing: "error" });
    await page.getByRole("button", { exact: true, name: "End" }).click();

    await expectSaved(call.id);

    expect(requests.complete).toStrictEqual([{ connectionId: id, turns: TYPED_EXCHANGE }]);
    await expect(page.getByRole("heading", { name: "Call ended" })).toBeVisible();

    await page.context().close();
  });

  test("calling straight back after a drop carries the call on while the provider still holds the old one, and the save covers the whole call", async ({
    browser,
  }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const call = await createCall(learner);
    const page = await openAs(browser, learner.user);
    const requests = observeCall({ conversationId: call.id, page });

    const peer = await answerLiveCalls(page, "answers");
    const dropped = await startCall({ conversationId: call.id, page });
    await typeReply(page, "Is it still free?");
    await answerChecks({ page, sessionId: dropped.providerSessionId, standing: "held" });
    await peer.drop();

    await expect(page.getByText("The call dropped")).toBeVisible();

    await page.getByRole("button", { name: "Call again" }).click();

    const transcript = page.getByRole("log", { name: "Conversation" });

    // The character resumes only when the call so far reached the provider.
    await expect(transcript.getByText(CHARACTER_RESUME)).toBeVisible();
    await expect(transcript.getByText(RENTING_SCENARIO.openingLine)).toHaveCount(1);

    const reconnected = await connectionFor(call.id);

    expect(reconnected.id).not.toBe(dropped.id);

    await page.getByRole("button", { exact: true, name: "End" }).click();

    await expect
      .poll(() => requests.complete)
      .toStrictEqual([
        {
          connectionId: reconnected.id,
          turns: [...TYPED_EXCHANGE, { speaker: "character", text: CHARACTER_RESUME }],
        },
      ]);

    await page.context().close();
  });

  test("a reconnect that doesn't go live leaves the call dropped, and ending it saves the whole call under the latest connection", async ({
    browser,
  }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const call = await createCall(learner);
    const page = await openAs(browser, learner.user);
    const requests = observeCall({ conversationId: call.id, page });

    const peer = await answerLiveCalls(page, "answers");
    await startCall({ conversationId: call.id, page });
    await typeReply(page, "Is it still free?");
    await peer.drop();
    const dropped = page.getByText("The call dropped");

    await expect(dropped).toBeVisible();

    // The first reconnect can't connect.
    await page.route("**/live-session/**", (route) => route.fulfill({ status: 503 }));
    await page.getByRole("button", { name: "Call again" }).click();

    await expect(dropped).toBeVisible();

    // The learner ends the call while the second still rings, its reservation still on its way:
    // End ends the call, on what was said, not only the redial.
    const held = { reservation: false };

    await page.route(`**/conversation/${call.id}`, async (route) => {
      const args: unknown = JSON.parse(route.request().postData() ?? "null");
      const reserving = Array.isArray(args) && getString(args[0], "conversationId") === call.id;
      const hold = reserving && !held.reservation;
      held.reservation ||= hold;
      await (hold ? setTimeout(1500) : Promise.resolve());
      await route.fallback();
    });

    await page.getByRole("button", { name: "Call again" }).click();
    await page.getByRole("button", { exact: true, name: "End" }).click();

    await expectSaved(call.id);

    const latest = await connectionFor(call.id);

    await expect(page.getByText("Calling Linda…")).toBeHidden();
    expect(requests.offers).toBe(2);

    await expect(
      db.$count(tables.liveCallConnections, eq(tables.liveCallConnections.conversationId, call.id)),
    ).resolves.toBe(3);

    expect(requests.complete).toStrictEqual([{ connectionId: latest.id, turns: TYPED_EXCHANGE }]);

    await page.context().close();
  });

  test("hiding a live call ends it and saves the learner's reply once", async ({ browser }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const call = await createCall(learner);
    const page = await openAs(browser, learner.user);
    const requests = observeCall({ conversationId: call.id, page });

    await answerLiveCalls(page, "answers");
    const { id } = await startCall({ conversationId: call.id, page });
    await typeReply(page, "Is it still free?");

    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect
      .poll(() => connectionFor(call.id))
      .toMatchObject({ endReason: "learner", state: "ended" });

    await page.evaluate(() => {
      globalThis.dispatchEvent(new PageTransitionEvent("pagehide"));
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expectSaved(call.id);

    expect(requests.complete).toStrictEqual([{ connectionId: id, turns: TYPED_EXCHANGE }]);

    await page.context().close();
  });

  test("leaving while End is waiting still ends the call at once", async ({ browser }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const call = await createCall(learner);
    const page = await openAs(browser, learner.user);
    const requests = observeCall({ conversationId: call.id, page });

    await answerLiveCalls(page, "answers");
    const { id } = await startCall({ conversationId: call.id, page });
    const held = Promise.withResolvers<null>();

    await page.route(`**/conversation/${call.id}`, async (route) => {
      const args: unknown = JSON.parse(route.request().postData() ?? "null");

      if (Array.isArray(args) && args[1] === id) {
        await held.promise;
      }

      await route.fallback();
    });

    try {
      await page.getByRole("button", { exact: true, name: "End" }).click();

      await expect.poll(() => requests.end).toContain(id);

      await page.evaluate(() => globalThis.dispatchEvent(new PageTransitionEvent("pagehide")));

      await expect
        .poll(() => connectionFor(call.id))
        .toMatchObject({ endReason: "learner", state: "ended" });
    } finally {
      held.resolve(null);
      await page.context().close();
    }
  });

  test("closing the tab mid-call ends its connection at once", async ({ browser }) => {
    const learner = await createLanguageLearner({ withSubscription: true });
    const call = await createCall(learner);
    const page = await openAs(browser, learner.user);

    await answerLiveCalls(page, "answers");
    await startCall({ conversationId: call.id, page });
    await page.close({ runBeforeUnload: true });

    await expect
      .poll(() => connectionFor(call.id))
      .toMatchObject({ endReason: "learner", state: "ended" });

    await page.context().close();
  });
});
