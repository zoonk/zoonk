import { beforeEach, describe, expect, it, vi } from "vitest";
import { blockTestProviderFetch } from "../../../_utils/block-test-provider-fetch";
import { createGptRealtimeSession, hangUpGptRealtimeSession } from "./gpt-realtime-session";

vi.mock("server-only", () => ({}));

vi.mock("../../../_utils/block-test-provider-fetch", () => ({ blockTestProviderFetch: vi.fn() }));

const CALL = {
  instructions: "Be Diane.",
  language: "en",
  sdp: "offer",
  signal: new AbortController().signal,
  speaker: "woman" as const,
};

function openAiSays(status: number, body = "", headers: Record<string, string> = {}) {
  vi.mocked(blockTestProviderFetch).mockResolvedValue(new Response(body, { headers, status }));
}

/** A plain field, from the bytes that go out. OpenAI skips a part with a file name, and says the model is missing. */
function readField(wire: string, name: string): string | undefined {
  return wire.split(`form-data; name="${name}"\r\n\r\n`)[1]?.split("\r\n--")[0];
}

describe("a GPT Realtime call", () => {
  beforeEach(() => {
    vi.mocked(blockTestProviderFetch).mockReset();
  });

  it("answers by itself and stops when the person goes on, as the character we fixed", async () => {
    openAiSays(201, "v=0", { Location: "/v1/realtime/calls/rtc_1" });

    await expect(createGptRealtimeSession(CALL)).resolves.toStrictEqual({
      sdp: "v=0",
      sessionId: "rtc_1",
    });

    const [, request] = vi.mocked(blockTestProviderFetch).mock.lastCall ?? [];
    const wire = await new Response(request?.body).text();

    expect(readField(wire, "sdp")).toBe("offer");

    expect(JSON.parse(readField(wire, "session") ?? "{}")).toMatchObject({
      audio: {
        input: { turn_detection: { create_response: true, interrupt_response: true } },
        output: { voice: "marin" },
      },
      instructions: "Be Diane.",
      model: "gpt-realtime-2.1",
      type: "realtime",
    });
  });

  it("rejects a start OpenAI refuses, or one with no name to hang it up by", async () => {
    openAiSays(429, "insufficient_quota");

    await expect(createGptRealtimeSession(CALL)).rejects.toThrow("insufficient_quota");

    openAiSays(201, "v=0");

    await expect(createGptRealtimeSession(CALL)).rejects.toThrow("didn't start");
  });

  it("hangs a call up, says when it was already over, and rejects when OpenAI doesn't say", async () => {
    openAiSays(200);

    await expect(hangUpGptRealtimeSession("rtc_1")).resolves.toBe("hungUp");

    openAiSays(404);

    await expect(hangUpGptRealtimeSession("rtc_1")).resolves.toBe("alreadyEnded");

    openAiSays(503);

    await expect(hangUpGptRealtimeSession("rtc_1")).rejects.toThrow("503");
  });
});
