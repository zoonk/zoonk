import { randomUUID } from "node:crypto";
import { authenticatedCallFixture } from "@/workflows/calls/_test-utils/live-call-fixtures";
import { liveCallDeadlineWorkflow } from "@/workflows/calls/live-call-deadline-workflow";
import { checkConversationObjectives } from "@zoonk/ai/tasks/language/conversation-objectives";
import {
  createLiveCallSession,
  hangUpLiveCallSession,
  isLiveCallAvailable,
} from "@zoonk/ai/tasks/language/live-call-session";
import { LIVE_CALL_WRAP_UP_SECONDS } from "@zoonk/core/entitlements/limits";
import {
  languageConversationObjectiveCheckSchema,
  languageConversationSetupSchema,
  liveCallSdpResponseSchema,
} from "@zoonk/core/language/conversations/conversation-contract";
import { prisma } from "@zoonk/db";
import { LIVE_CALL_SDP_OFFER, RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { POST as checkObjectives } from "../objective-checks/route";
import { POST as end } from "./[connectionId]/end/route";
import { POST as redeem } from "./[connectionId]/sdp/route";
import { POST as reserve } from "./route";

vi.mock("@zoonk/ai/tasks/language/conversation-objectives", () => ({
  checkConversationObjectives: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/language/live-call-session", () => ({
  createLiveCallSession: vi.fn(),
  hangUpLiveCallSession: vi.fn(),
  isLiveCallAvailable: vi.fn(),
}));

function request(path: string, body?: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

function reserveCall(conversationId: string, body?: unknown) {
  return reserve(request(`/v1/language-conversations/${conversationId}/connections`, body), {
    params: Promise.resolve({ conversationId }),
  });
}

function redeemCall(conversationId: string, connectionId: string, body?: unknown) {
  return redeem(
    request(
      `/v1/language-conversations/${conversationId}/connections/${connectionId}/sdp`,
      body ?? { sdp: LIVE_CALL_SDP_OFFER },
    ),
    { params: Promise.resolve({ connectionId, conversationId }) },
  );
}

function endCall(conversationId: string, connectionId: string) {
  return end(
    request(`/v1/language-conversations/${conversationId}/connections/${connectionId}/end`),
    { params: Promise.resolve({ connectionId, conversationId }) },
  );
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
    vi.mocked(isLiveCallAvailable).mockReturnValue(true);

    vi.mocked(createLiveCallSession).mockImplementation(async () => ({
      sdp: "answer",
      sessionId: randomUUID(),
    }));

    vi.mocked(hangUpLiveCallSession).mockReset();
  });

  it("reserves without spend, starts the deadline run, then redeems and ends once", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const response = await reserveCall(conversationId);

    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    const setup = languageConversationSetupSchema.parse(await response.json());

    expect(createLiveCallSession).not.toHaveBeenCalled();
    expect(setup.seconds - setup.talkSeconds).toBe(LIVE_CALL_WRAP_UP_SECONDS);

    expect(start).toHaveBeenCalledWith(liveCallDeadlineWorkflow, [
      { connectionId: setup.connectionId, deadlineAt: new Date(setup.deadlineAt) },
    ]);

    const answer = await redeemCall(conversationId, setup.connectionId, {
      sdp: LIVE_CALL_SDP_OFFER,
      sessionConfig: { instructions: "untrusted", model: "untrusted" },
    });

    expect(answer.status).toBe(201);
    expect(answer.headers.get("Cache-Control")).toBe("no-store");

    const { sessionId } = liveCallSdpResponseSchema.parse(await answer.json());

    expect(createLiveCallSession).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ sdp: LIVE_CALL_SDP_OFFER, voice: setup.voice }),
    );

    expect(vi.mocked(createLiveCallSession).mock.calls[0]?.[0].instructions).not.toBe("untrusted");
    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(409);
    await expect(statusOf(endCall(conversationId, setup.connectionId))).resolves.toBe(200);
    await expect(statusOf(endCall(conversationId, setup.connectionId))).resolves.toBe(200);
    expect(hangUpLiveCallSession).toHaveBeenCalledExactlyOnceWith(sessionId);

    await expect(
      prisma.liveCallConnection.findUniqueOrThrow({ where: { id: setup.connectionId } }),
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
      prisma.liveCallConnection.findFirstOrThrow({ where: { conversationId } }),
    ).resolves.toMatchObject({ costMicros: 0, endReason: "failed", state: "ended" });

    expect(createLiveCallSession).not.toHaveBeenCalled();

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "POST /v1/language-conversations/[conversationId]/connections 503",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });

  it("answers a call OpenAI couldn't create as retryable, reported once with its error", async () => {
    const sent = recordFailureReports();
    const { conversationId } = await authenticatedCallFixture();
    const setup = await setupOf(reserveCall(conversationId));
    const failure = new Error("OpenAI is unavailable");
    vi.mocked(createLiveCallSession).mockRejectedValueOnce(failure);

    const response = await redeemCall(conversationId, setup.connectionId);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "CALL_RETRYABLE" } });

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "POST /v1/language-conversations/[conversationId]/connections/[connectionId]/sdp 503",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });

  it("rechecks availability at SDP and refuses paused calls without provider creation", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const reserved = await reserveCall(conversationId);
    const setup = languageConversationSetupSchema.parse(await reserved.json());
    vi.mocked(isLiveCallAvailable).mockReturnValue(false);
    const response = await redeemCall(conversationId, setup.connectionId);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "CALLS_PAUSED" } });
    expect(createLiveCallSession).not.toHaveBeenCalled();
  });

  it("ends a call whose hangup OpenAI didn't confirm, marked unconfirmed", async () => {
    const { conversationId } = await authenticatedCallFixture();

    const setup = await setupOf(reserveCall(conversationId));

    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(201);

    vi.mocked(hangUpLiveCallSession).mockRejectedValue(new Error("OpenAI is unavailable"));
    const response = await endCall(conversationId, setup.connectionId);

    expect(response.status).toBe(200);

    await expect(
      prisma.liveCallConnection.findUniqueOrThrow({ where: { id: setup.connectionId } }),
    ).resolves.toMatchObject({ endReason: "learner", endUnconfirmed: true, state: "ended" });
  });

  it("rejects malformed request bodies and connection IDs before spending", async () => {
    const { conversationId } = await authenticatedCallFixture();

    await expect(statusOf(reserveCall(conversationId, { takeover: "yes" }))).resolves.toBe(400);

    await expect(statusOf(reserveCall(conversationId, { requestId: randomUUID() }))).resolves.toBe(
      400,
    );

    await expect(statusOf(redeemCall(conversationId, "bad-id"))).resolves.toBe(400);

    await expect(statusOf(redeemCall(conversationId, randomUUID(), { sdp: "" }))).resolves.toBe(
      400,
    );

    expect(start).not.toHaveBeenCalled();
    expect(createLiveCallSession).not.toHaveBeenCalled();
  });

  it("refuses a malformed SDP offer before the provider-started state", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const setup = await setupOf(reserveCall(conversationId));

    await expect(
      statusOf(redeemCall(conversationId, setup.connectionId, { sdp: "x" })),
    ).resolves.toBe(400);

    await expect(
      prisma.liveCallConnection.findUniqueOrThrow({ where: { id: setup.connectionId } }),
    ).resolves.toMatchObject({ startedAt: null, state: "reserved" });

    expect(createLiveCallSession).not.toHaveBeenCalled();
    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(201);
  });

  it("accepts a zero-byte body stream and still reaches authorization for an empty POST", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const path = `/v1/language-conversations/${conversationId}/connections`;
    const empty = new NextRequest(`http://localhost${path}`, { body: "", method: "POST" });

    expect(empty.body).not.toBeNull();

    const response = await reserve(empty, { params: Promise.resolve({ conversationId }) });

    expect(response.status).toBe(201);

    const malformed = new NextRequest(`http://localhost${path}`, { body: "{", method: "POST" });

    await expect(
      statusOf(reserve(malformed, { params: Promise.resolve({ conversationId }) })),
    ).resolves.toBe(400);

    vi.mocked(headers).mockResolvedValue(new Headers());
    const anonymous = new NextRequest(`http://localhost${path}`, { body: "", method: "POST" });

    await expect(
      statusOf(reserve(anonymous, { params: Promise.resolve({ conversationId }) })),
    ).resolves.toBe(401);

    expect(createLiveCallSession).not.toHaveBeenCalled();
  });

  it("answers an objective check with the goals met and the progress cue", async () => {
    const { conversationId } = await authenticatedCallFixture();
    const setup = await setupOf(reserveCall(conversationId));

    await expect(statusOf(redeemCall(conversationId, setup.connectionId))).resolves.toBe(201);

    const [first, second] = RENTING_SCENARIO.objectives;

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce({
      data: { goodbye: false, met: [{ label: first?.label ?? "", learnerWords: "Is it free?" }] },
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

    expect(check).toStrictEqual({
      goodbye: false,
      objectivesMet: [first?.label],
      progress: {
        channel: "thinking",
        text: expect.stringContaining(`achieved "${first?.label}"`),
      },
    });

    expect(check.progress?.text).not.toContain(String(second?.label));
  });
});
