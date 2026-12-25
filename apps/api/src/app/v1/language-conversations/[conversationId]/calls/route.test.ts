import { randomUUID } from "node:crypto";
import { authenticatedCallFixture } from "@/workflows/calls/_test-utils/live-call-fixtures";
import { liveCallDeadlineWorkflow } from "@/workflows/calls/live-call-deadline-workflow";
import { checkCallGoodbye } from "@zoonk/ai/tasks/language/call-goodbye";
import {
  closeGeminiLiveSession,
  connectGeminiLiveSession,
  createGeminiLiveSession,
  isGeminiLiveAvailable,
} from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import {
  languageConversationObjectiveCheckSchema,
  languageConversationSetupSchema,
} from "@zoonk/core/language/conversations/conversation-contract";
import { LIVE_CALL_WRAP_UP_SECONDS } from "@zoonk/core/live-calls/live-call-limits";
import { liveCallSdpResponseSchema } from "@zoonk/core/live-calls/live-call-setup-contract";
import { db, foundRow } from "@zoonk/db";
import { LIVE_CALL_SDP_OFFER } from "@zoonk/testing/fixtures/language";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { POST as checkObjectives } from "../objective-checks/route";
import { POST as end } from "./[connectionId]/end/route";
import { POST as redeem } from "./[connectionId]/sdp/route";
import { POST as reserve } from "./route";

vi.mock("@zoonk/ai/tasks/language/call-goodbye", () => ({ checkCallGoodbye: vi.fn() }));

vi.mock("@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session", () => ({
  closeGeminiLiveSession: vi.fn(),
  connectGeminiLiveSession: vi.fn(),
  createGeminiLiveSession: vi.fn(),
  isGeminiLiveAvailable: vi.fn(),
}));

function request(path: string, body?: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

function reserveCall(conversationId: string) {
  return reserve(request(`/v1/language-conversations/${conversationId}/calls`), {
    params: Promise.resolve({ conversationId }),
  });
}

function redeemCall(conversationId: string, connectionId: string, body?: unknown) {
  return redeem(
    request(
      `/v1/language-conversations/${conversationId}/calls/${connectionId}/sdp`,
      body ?? { sdp: LIVE_CALL_SDP_OFFER },
    ),
    { params: Promise.resolve({ connectionId, conversationId }) },
  );
}

function endCall(conversationId: string, connectionId: string) {
  return end(request(`/v1/language-conversations/${conversationId}/calls/${connectionId}/end`), {
    params: Promise.resolve({ connectionId, conversationId }),
  });
}

async function statusOf(responsePromise: Promise<Response>) {
  const response = await responsePromise;
  return response.status;
}

async function setupOf(responsePromise: Promise<Response>) {
  const response = await responsePromise;
  return languageConversationSetupSchema.parse(await response.json());
}

describe("Live-call API adapters with real core and PostgreSQL", () => {
  beforeEach(() => {
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(true);

    vi.mocked(createGeminiLiveSession).mockImplementation(async () => randomUUID());
    vi.mocked(connectGeminiLiveSession).mockResolvedValue("answer");
    vi.mocked(closeGeminiLiveSession).mockReset().mockResolvedValue("ended");
  });

  it("reserves without spend, starts the deadline run, then redeems and ends once", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const response = await reserveCall(conversationId);

    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    const setup = languageConversationSetupSchema.parse(await response.json());

    expect(createGeminiLiveSession).not.toHaveBeenCalled();
    expect(setup.seconds - setup.talkSeconds).toBe(LIVE_CALL_WRAP_UP_SECONDS);

    expect(start).toHaveBeenCalledWith(liveCallDeadlineWorkflow, [
      { connectionId: setup.connectionId, deadlineAt: new Date(setup.deadlineAt) },
    ]);

    const answer = await redeemCall(conversationId, setup.connectionId);

    expect(answer.status).toBe(201);
    expect(answer.headers.get("Cache-Control")).toBe("no-store");

    expect(liveCallSdpResponseSchema.parse(await answer.json())).toStrictEqual({
      protocol: "gemini-live",
      sdp: "answer",
    });

    const [[connected] = []] = vi.mocked(connectGeminiLiveSession).mock.calls;

    expect(connected?.sdp).toBe(LIVE_CALL_SDP_OFFER);
    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(409);
    await expect(statusOf(endCall(conversationId, setup.connectionId))).resolves.toBe(204);
    await expect(statusOf(endCall(conversationId, setup.connectionId))).resolves.toBe(204);
    expect(closeGeminiLiveSession).toHaveBeenCalledExactlyOnceWith(connected?.sessionId);

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: setup.connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ endReason: "learner", state: "ended" });
  });

  it("answers a deadline run that can't start as retryable, reported once with its error, and ends the reservation", async () => {
    const sent = recordFailureReports();
    const { conversationId } = await authenticatedCallFixture();
    const failure = new Error("Queue unavailable");
    vi.mocked(start).mockRejectedValueOnce(failure);
    const response = await reserveCall(conversationId);

    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("5");
    await expect(response.json()).resolves.toMatchObject({ error: { code: "CALL_RETRYABLE" } });

    await expect(
      db.query.liveCallConnections.findFirst({ where: { conversationId } }).then(foundRow),
    ).resolves.toMatchObject({ costMicros: 0, endReason: "failed", state: "ended" });

    expect(createGeminiLiveSession).not.toHaveBeenCalled();

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "POST /v1/language-conversations/[conversationId]/calls 503",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });

  it("answers a call Google couldn't create as retryable, reported once with its error", async () => {
    const sent = recordFailureReports();
    const { conversationId } = await authenticatedCallFixture();
    const setup = await setupOf(reserveCall(conversationId));
    const failure = new Error("Google is unavailable");
    vi.mocked(createGeminiLiveSession).mockRejectedValueOnce(failure);

    const response = await redeemCall(conversationId, setup.connectionId);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "CALL_RETRYABLE" } });

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "POST /v1/language-conversations/[conversationId]/calls/[connectionId]/sdp 503",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });

  it("rechecks availability at SDP and refuses paused calls without provider creation", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const reserved = await reserveCall(conversationId);
    const setup = languageConversationSetupSchema.parse(await reserved.json());
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
    const response = await redeemCall(conversationId, setup.connectionId);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "CALLS_PAUSED" } });
    expect(createGeminiLiveSession).not.toHaveBeenCalled();
  });

  it("never makes the learner wait on Google to leave a call", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const setup = await setupOf(reserveCall(conversationId));

    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(201);

    vi.mocked(closeGeminiLiveSession).mockRejectedValue(new Error("Google is unavailable"));

    await expect(statusOf(endCall(conversationId, setup.connectionId))).resolves.toBe(204);

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: setup.connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ state: "live" });
  });

  it("rejects malformed request bodies and connection IDs before spending", async () => {
    const { conversationId } = await authenticatedCallFixture();

    await expect(statusOf(redeemCall(conversationId, "bad-id"))).resolves.toBe(400);

    await expect(statusOf(redeemCall(conversationId, randomUUID(), { sdp: "" }))).resolves.toBe(
      400,
    );

    const instructed = { sdp: LIVE_CALL_SDP_OFFER, sessionConfig: { instructions: "untrusted" } };

    await expect(statusOf(redeemCall(conversationId, randomUUID(), instructed))).resolves.toBe(400);

    expect(start).not.toHaveBeenCalled();
    expect(createGeminiLiveSession).not.toHaveBeenCalled();
  });

  it("refuses a malformed SDP offer before the provider-started state", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const setup = await setupOf(reserveCall(conversationId));

    await expect(
      statusOf(redeemCall(conversationId, setup.connectionId, { sdp: "x" })),
    ).resolves.toBe(400);

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: setup.connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ startedAt: null, state: "reserved" });

    expect(createGeminiLiveSession).not.toHaveBeenCalled();
    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(201);
  });

  it("returns only the goodbye decision on a practice call", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const setup = await setupOf(reserveCall(conversationId));

    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(201);

    vi.mocked(checkCallGoodbye).mockResolvedValueOnce({
      data: { goodbye: false },
      provenance: {
        generatedAt: new Date().toISOString(),
        latencyMs: 1,
        model: "test",
        promptVersion: "test",
        provider: "openai",
        requestedModel: "test",
        runId: "test",
        usage: {},
      },
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    });

    const response = await checkObjectives(
      request(`/v1/language-conversations/${conversationId}/objective-checks`, {
        connectionId: setup.connectionId,
        turns: [
          { speaker: "learner", text: "Is it free?" },
          { speaker: "character", text: "Yes, it is." },
        ],
      }),
      { params: Promise.resolve({ conversationId }) },
    );

    expect(response.status).toBe(200);

    const check = languageConversationObjectiveCheckSchema.parse(await response.json());

    expect(check).toStrictEqual({ goodbye: false });
  });
});
