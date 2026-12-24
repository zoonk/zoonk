import { beforeEach, describe, expect, it, vi } from "vitest";
import { blockTestProviderFetch } from "../../../_utils/block-test-provider-fetch";
import { openGeminiLiveSocket } from "./gemini-live-api";
import {
  closeGeminiLiveSession,
  connectGeminiLiveSession,
  createGeminiLiveSession,
} from "./gemini-live-session";
import type * as GeminiLiveApi from "./gemini-live-api";

vi.mock("server-only", () => ({}));

/** Only the network is replaced: Google's answers below are the ones it gave on real calls. */
vi.mock("./gemini-live-api", async (importOriginal) => {
  const original = await importOriginal<typeof GeminiLiveApi>();
  return { ...original, openGeminiLiveSocket: vi.fn() };
});

vi.mock("../../../_utils/block-test-provider-fetch", () => ({ blockTestProviderFetch: vi.fn() }));

const SESSION = {
  instructions: "Be Linda.",
  pace: "conversation" as const,
  signal: new AbortController().signal,
  turns: [],
  voice: { language: "en-US", voice: "callirrhoe" },
};

function answer(status: number, body: unknown) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
}

class FakeSocket extends EventTarget {
  binaryType = "blob";
  close = vi.fn();
  sent: { event_type: string }[] = [];
  private readonly reply: (event: { event_type: string }) => object | null;

  constructor(reply: (event: { event_type: string }) => object | null) {
    super();
    this.reply = reply;
    queueMicrotask(() => this.dispatchEvent(new Event("open")));
  }

  send(data: string) {
    const event = JSON.parse(data);
    this.sent.push(event);
    const reply = this.reply(event);

    if (reply) {
      const message = new TextEncoder().encode(JSON.stringify(reply)).buffer;
      queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", { data: message })));
    }
  }
}

function googleSays(reply: (event: { event_type: string }) => object | null) {
  const opened: FakeSocket[] = [];

  vi.mocked(openGeminiLiveSocket).mockImplementation(() => {
    const socket = new FakeSocket(reply);
    opened.push(socket);
    return socket as unknown as WebSocket;
  });

  return opened;
}

function refusal(message: string) {
  return { error: { code: "invalid_request", message }, event_type: "error" };
}

describe("a Gemini Live session", () => {
  beforeEach(() => {
    vi.mocked(blockTestProviderFetch).mockReset();
  });

  it("fixes the character's instructions, voice and patience, and carries on a call silently", async () => {
    vi.mocked(blockTestProviderFetch).mockImplementation(async () => answer(200, { id: "v1_abc" }));

    await expect(createGeminiLiveSession(SESSION)).resolves.toBe("v1_abc");

    await createGeminiLiveSession({
      ...SESSION,
      pace: "longTurns",
      turns: [{ speaker: "learner", text: "Is the room free?" }],
    });

    const bodies = await Promise.all(
      vi
        .mocked(blockTestProviderFetch)
        .mock.calls.map(([, init]): Promise<unknown> => new Response(init?.body).json()),
    );

    expect(bodies[0]).toStrictEqual({
      generation_config: {
        audio_config: { end_of_speech_sensitivity: "low", silence_duration_ms: 1200 },
        speech_config: [SESSION.voice],
      },
      model: "gemini-live-1",
      store: false,
      system_instruction: "Be Linda.",
    });

    expect(bodies[1]).toMatchObject({
      generation_config: { audio_config: { silence_duration_ms: 3000 } },
      input: [{ content: [{ text: "Is the room free?", type: "text" }], type: "user_input" }],
      input_mode: "silent",
    });
  });

  it("connects the app with a token that can't change the call, trying a gateway error once more", async () => {
    vi.mocked(blockTestProviderFetch)
      .mockResolvedValueOnce(answer(200, { auth_token: "auth_tokens/abc" }))
      .mockResolvedValueOnce(answer(502, "<!DOCTYPE html>"))
      .mockResolvedValueOnce(answer(200, { answer_sdp: "v=0" }));

    await expect(
      connectGeminiLiveSession({ sdp: "offer", sessionId: "v1_abc", signal: SESSION.signal }),
    ).resolves.toBe("v=0");

    const [url, init] = vi.mocked(blockTestProviderFetch).mock.lastCall ?? [];

    expect(url).toContain("/v1_abc:webrtc?auth_token=auth_tokens%2Fabc");
    expect(init?.headers).not.toHaveProperty("x-goog-api-key");
  });

  it.each([502, 400])("fails when Google keeps answering %i", async (status) => {
    vi.mocked(blockTestProviderFetch)
      .mockResolvedValueOnce(answer(200, { auth_token: "auth_tokens/abc" }))
      .mockImplementation(async () => answer(status, "no"));

    await expect(
      connectGeminiLiveSession({ sdp: "offer", sessionId: "v1_abc", signal: SESSION.signal }),
    ).rejects.toThrow(`(${status})`);
  });

  it("knows a call that's over, and one an app still holds", async () => {
    googleSays(() => refusal("Interaction has already ended and cannot be reconnected."));

    await expect(closeGeminiLiveSession("v1_abc")).resolves.toBe("ended");

    googleSays(() => refusal("another client is already connected"));

    await expect(closeGeminiLiveSession("v1_abc")).resolves.toBe("held");
  });

  it("ends a call nobody is on", async () => {
    const opened = googleSays(({ event_type: type }) => ({
      event_type:
        type === "interaction.connect" ? "interaction.connected" : "interaction.cancelled",
    }));

    await expect(closeGeminiLiveSession("v1_abc")).resolves.toBe("ended");

    expect(opened[0]?.sent).toStrictEqual([
      { event_type: "interaction.connect", id: "v1_abc" },
      { event_type: "interaction.cancel" },
    ]);
  });

  it("never takes an answer it doesn't know for an ended call", async () => {
    googleSays(() => refusal("Internal error encountered."));

    await expect(closeGeminiLiveSession("v1_abc")).rejects.toThrow("Internal error encountered.");
  });
});
