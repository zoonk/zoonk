import { randomUUID } from "node:crypto";
import { authenticatedCallFixture } from "@/workflows/calls/_test-utils/live-call-fixtures";
import { GEMINI_LIVE_MODEL } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-model";
import {
  closeGeminiLiveSession,
  createGeminiLiveSession,
} from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import {
  createGptLiveSession,
  hangUpGptLiveSession,
  recordGptLiveUsage,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { LIVE_CALL_SDP_OFFER } from "@zoonk/testing/fixtures/language";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as startCall } from "../calls/route";
import { POST as end } from "./[connectionId]/end/route";
import { POST as redeem } from "./[connectionId]/sdp/route";
import { POST as reserve } from "./route";

vi.mock("@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session", () => ({
  createGptLiveSession: vi.fn(),
  hangUpGptLiveSession: vi.fn(),
  isGptLiveAvailable: vi.fn(() => true),
  isGptLiveSessionOn: vi.fn(async () => true),
  recordGptLiveUsage: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session", () => ({
  closeGeminiLiveSession: vi.fn(),
  connectGeminiLiveSession: vi.fn(),
  createGeminiLiveSession: vi.fn(),
  isGeminiLiveAvailable: vi.fn(() => true),
}));

const TURNS = [
  { speaker: "character", text: "Hi! Are you calling about the apartment?" },
  { speaker: "learner", text: "Is it still available?" },
];

const SPOKEN = { channel: "commentary", text: expect.any(String) };

function post(path: string, body?: unknown) {
  return new NextRequest(`http://localhost/v1/language-conversations/${path}`, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

async function answerOf(response: Promise<Response>) {
  const { json, status } = await response.then(async (answer) => ({
    json: await answer.json(),
    status: answer.status,
  }));

  return { json, status };
}

function connect(conversationId: string, body?: unknown) {
  return answerOf(
    reserve(post(`${conversationId}/connections`, body), {
      params: Promise.resolve({ conversationId }),
    }),
  );
}

/** v2.13.0's offer, with the call so far where those apps put it. */
function offer(conversationId: string, connectionId: string) {
  return answerOf(
    redeem(
      post(`${conversationId}/connections/${connectionId}/sdp`, {
        sdp: LIVE_CALL_SDP_OFFER,
        sessionConfig: { model: "untrusted", providerOptions: { zoonk: { turns: TURNS } } },
      }),
      { params: Promise.resolve({ connectionId, conversationId }) },
    ),
  );
}

function hangUp(conversationId: string, connectionId: string) {
  return answerOf(
    end(post(`${conversationId}/connections/${connectionId}/end`), {
      params: Promise.resolve({ connectionId, conversationId }),
    }),
  );
}

async function liveCall(conversationId: string) {
  const { json } = await connect(conversationId);
  await offer(conversationId, json.connectionId);

  return db.query.liveCallConnections
    .findFirst({ where: { id: json.connectionId } })
    .then(foundRow);
}

async function anotherConversation(conversationId: string) {
  const { id: _id, ...first } = foundRow(
    await db.query.languageConversations.findFirst({ where: { id: conversationId } }),
  );

  return db
    .insert(tables.languageConversations)
    .values({ ...first, scenario: first.scenario ?? {}, startedAt: null })
    .returning()
    .then(foundRow);
}

/** A reservation a newer client made. */
async function openGeminiCall(conversationId: string) {
  const { userId } = foundRow(
    await db.query.languageConversations.findFirst({ where: { id: conversationId } }),
  );

  return {
    conversationId,
    costMicros: 0,
    deadlineAt: new Date(Date.now() + 120_000),
    heldSeconds: 60,
    liveModel: GEMINI_LIVE_MODEL,
    userId,
  };
}

/** The fields are v2.13.0's own, written out: those apps can't be changed to follow our schemas. */
describe("the calls of the v2.13.0 store apps", () => {
  beforeEach(() => {
    vi.mocked(createGeminiLiveSession).mockReset();
    vi.mocked(hangUpGptLiveSession).mockReset().mockResolvedValue("hungUp");
    vi.mocked(recordGptLiveUsage).mockReset();

    vi.mocked(createGptLiveSession)
      .mockReset()
      .mockImplementation(async () => ({ sdp: "answer", sessionId: randomUUID() }));
  });

  it("answers a whole call in the shapes those apps read, on GPT-Live", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const reserved = await connect(conversationId, { takeover: false });

    expect(reserved).toStrictEqual({
      json: {
        connectionId: expect.any(String),
        continuesCall: false,
        deadlineAt: expect.any(String),
        script: {
          cues: {
            checkIn: SPOKEN,
            goodbye: SPOKEN,
            noBackend: { channel: "thinking", text: expect.any(String) },
            opening: SPOKEN,
            typedReply: SPOKEN,
          },
          timing: {
            answerWaitMs: 8000,
            characterQuietMs: 1500,
            checkInMs: 25_000,
            goodbyeQuietMs: 3000,
            goodbyeRetryMs: 8000,
            openingRetryMs: 5000,
            quietGoodbyeMs: 50_000,
            quietHintMs: 12_000,
          },
        },
        seconds: expect.any(Number),
        sessionUrl: `/v1/language-conversations/${conversationId}/connections/${reserved.json.connectionId}/sdp`,
        talkSeconds: expect.any(Number),
        voice: "marin",
      },
      status: 201,
    });

    const { connectionId } = reserved.json;
    const answered = await offer(conversationId, connectionId);

    expect(answered).toStrictEqual({
      json: { sdp: "answer", sessionId: expect.any(String) },
      status: 201,
    });

    expect(createGeminiLiveSession).not.toHaveBeenCalled();

    const [[session] = []] = vi.mocked(createGptLiveSession).mock.calls;

    expect(session).toMatchObject({ sdp: LIVE_CALL_SDP_OFFER, turns: [], voice: "marin" });

    await expect(hangUp(conversationId, connectionId)).resolves.toStrictEqual({
      json: { endReason: "learner", status: "closed" },
      status: 200,
    });

    expect(hangUpGptLiveSession).toHaveBeenCalledExactlyOnceWith(answered.json.sessionId);
  });

  it("carries a dropped call on from the turns those apps send with their offer", async () => {
    const { conversationId } = await authenticatedCallFixture();
    await liveCall(conversationId);

    const again = await connect(conversationId);
    await offer(conversationId, again.json.connectionId);

    expect(again.json.continuesCall).toBe(true);
    expect(vi.mocked(createGptLiveSession).mock.lastCall?.[0].turns).toStrictEqual(TURNS);
  });

  it("keeps a call open in another conversation until the learner takes it over", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const first = await liveCall(conversationId);
    const { id } = await anotherConversation(conversationId);

    // It has been on for two minutes, past its one minute of talk time.
    await db
      .update(tables.liveCallConnections)
      .set({ createdAt: new Date(Date.now() - 120_000), startedAt: new Date(Date.now() - 120_000) })
      .where(eq(tables.liveCallConnections.id, first.id));

    await expect(connect(id)).resolves.toMatchObject({
      json: {
        error: { code: "CALL_IN_PROGRESS", details: { connectionId: first.id, conversationId } },
      },
      status: 409,
    });

    // A newer client can't end it either.
    await expect(
      answerOf(startCall(post(`${id}/calls`), { params: Promise.resolve({ conversationId: id }) })),
    ).resolves.toMatchObject({ json: { error: { code: "CALL_IN_PROGRESS" } }, status: 409 });

    expect(hangUpGptLiveSession).not.toHaveBeenCalled();

    await expect(connect(id, { takeover: true })).resolves.toMatchObject({ status: 201 });

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: first.id } }).then(foundRow),
    ).resolves.toMatchObject({ endReason: "takeover", state: "ended" });

    // Nothing but the hangup says the first call was in use, and its learner pays for that time.
    const usage = foundRow(
      await db.query.usageRecords.findFirst({ where: { targetId: first.id } }),
    );

    expect(usage.seconds).toBe(60);
    // Two minutes at GPT-Live's price, and the call's checks.
    expect(usage.costMicros).toBeGreaterThanOrEqual(110_000);
  });

  it("never offers to take over a Gemini Live call, which only its own app can end", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const { id } = await anotherConversation(conversationId);

    await db
      .insert(tables.liveCallConnections)
      .values({
        ...(await openGeminiCall(conversationId)),
        providerSessionId: `v1_${randomUUID()}`,
        startedAt: new Date(),
        state: "live",
      });

    vi.mocked(closeGeminiLiveSession).mockResolvedValue("held");

    await expect(connect(id, { takeover: true })).resolves.toMatchObject({
      json: { error: { code: "PREVIOUS_CONNECTION_CLOSING" } },
      status: 409,
    });
  });

  it("neither answers nor confirms the end of a call reserved for Gemini Live", async () => {
    const { conversationId } = await authenticatedCallFixture();

    const { id } = foundRow(
      await db
        .insert(tables.liveCallConnections)
        .values(await openGeminiCall(conversationId))
        .returning(),
    );

    await expect(offer(conversationId, id)).resolves.toMatchObject({ status: 404 });
    expect(createGptLiveSession).not.toHaveBeenCalled();

    await db
      .update(tables.liveCallConnections)
      .set({ providerSessionId: `v1_${randomUUID()}`, startedAt: new Date(), state: "live" })
      .where(eq(tables.liveCallConnections.id, id));

    vi.mocked(closeGeminiLiveSession).mockResolvedValue("held");

    await expect(hangUp(conversationId, id)).resolves.toMatchObject({
      json: { error: { code: "PREVIOUS_CONNECTION_CLOSING" } },
      status: 409,
    });
  });

  it("hangs up a call ended while it was being created, records what OpenAI bills for it and charges the learner nothing", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const { json } = await connect(conversationId);
    const creation = Promise.withResolvers<{ sdp: string; sessionId: string }>();
    vi.mocked(createGptLiveSession).mockReturnValueOnce(creation.promise);

    const offered = offer(conversationId, json.connectionId);
    await vi.waitFor(() => expect(createGptLiveSession).toHaveBeenCalledOnce());
    await hangUp(conversationId, json.connectionId);
    creation.resolve({ sdp: "answer", sessionId: "late" });

    await expect(offered).resolves.toMatchObject({ status: 409 });
    expect(hangUpGptLiveSession).toHaveBeenCalledExactlyOnceWith("late");

    await expect(
      db.query.usageRecords.findFirst({ where: { targetId: json.connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ costMicros: 0, seconds: 0 });

    expect(recordGptLiveUsage).toHaveBeenCalledOnce();
  });

  it("ends a call whose hangup OpenAI didn't confirm, so the next one can start", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const { id } = await liveCall(conversationId);
    vi.mocked(hangUpGptLiveSession).mockRejectedValueOnce(new Error("OpenAI is unavailable"));

    await expect(hangUp(conversationId, id)).resolves.toMatchObject({ status: 200 });

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id } }).then(foundRow),
    ).resolves.toMatchObject({ state: "ended" });
  });
});
