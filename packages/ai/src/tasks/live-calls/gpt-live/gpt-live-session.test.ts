import { beforeEach, describe, expect, it, vi } from "vitest";
import { blockTestProviderFetch } from "../../../_utils/block-test-provider-fetch";
import { createGptLiveSession, hangUpGptLiveSession, isGptLiveSessionOn } from "./gpt-live-session";

vi.mock("server-only", () => ({}));

/** Only the network is replaced: OpenAI's answers below are the ones it gave on real calls. */
vi.mock("../../../_utils/block-test-provider-fetch", () => ({ blockTestProviderFetch: vi.fn() }));

const CALL = {
  greeting: "Greet the caller now.",
  instructions: "Be Linda.",
  sdp: "offer",
  signal: new AbortController().signal,
  turns: [{ speaker: "learner" as const, text: "Is the room free?" }],
  voice: "marin",
};

const OVER = {
  error: {
    code: "session_id_not_found",
    message: "No session found for the provided session_id",
    type: "invalid_request_error",
  },
};

function openAiSays(status: number, body: unknown) {
  vi.mocked(blockTestProviderFetch).mockResolvedValue(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
}

describe("a GPT-Live session", () => {
  beforeEach(() => {
    vi.mocked(blockTestProviderFetch).mockReset();
  });

  it("fixes the character's instructions, voice and patience, with the call so far before the greeting", async () => {
    openAiSays(201, { session: { id: "live_1" }, transport: { sdp: "v=0", type: "webrtc" } });

    await expect(createGptLiveSession(CALL)).resolves.toStrictEqual({
      sdp: "v=0",
      sessionId: "live_1",
    });

    const [, request] = vi.mocked(blockTestProviderFetch).mock.lastCall ?? [];

    await expect(new Response(request?.body).json()).resolves.toMatchObject({
      session: {
        audio: { output: { voice: "marin" } },
        input: [
          { content: [{ text: "Is the room free?" }], role: "user" },
          { content: [{ text: "Greet the caller now." }], role: "developer" },
        ],
        instructions: "Be Linda.",
        model: "gpt-live-1.1",
        speech_eagerness: "low",
        store: false,
      },
      transport: { sdp: "offer", type: "webrtc" },
    });
  });

  it("rejects a start OpenAI refuses, so another model can take the call", async () => {
    openAiSays(429, { error: { code: "insufficient_quota" } });

    await expect(createGptLiveSession(CALL)).rejects.toThrow("insufficient_quota");
  });

  it("hangs a session up, says when it was already over, and rejects when OpenAI doesn't say", async () => {
    openAiSays(200, "");

    await expect(hangUpGptLiveSession("live_1")).resolves.toBe("hungUp");

    openAiSays(404, OVER);

    await expect(hangUpGptLiveSession("live_1")).resolves.toBe("alreadyEnded");

    openAiSays(503, "");

    await expect(hangUpGptLiveSession("live_1")).rejects.toThrow("503");
  });

  it("takes a session as on unless OpenAI says there's no such session", async () => {
    openAiSays(400, "Bad Request");

    await expect(isGptLiveSessionOn("live_1")).resolves.toBe(true);

    openAiSays(404, OVER);

    await expect(isGptLiveSessionOn("live_1")).resolves.toBe(false);
  });
});
