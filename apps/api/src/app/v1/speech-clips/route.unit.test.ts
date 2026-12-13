import { requestSpeechClip } from "@zoonk/core/audio/request-speech-clip";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST as postSpeechClip } from "./route";

vi.mock("@zoonk/core/audio/request-speech-clip", () => ({ requestSpeechClip: vi.fn() }));

describe("POST /v1/speech-clips", () => {
  it("answers a clip no voice could read as unavailable, reported once with its error", async () => {
    const sent = recordFailureReports();
    const failure = new Error("Speech provider unavailable");
    vi.mocked(requestSpeechClip).mockResolvedValueOnce({ error: failure, status: "failed" });

    const response = await postSpeechClip(
      new NextRequest("http://localhost/v1/speech-clips", {
        body: JSON.stringify({ language: "es", text: "Hola" }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "SPEECH_UNAVAILABLE" } });

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "POST /v1/speech-clips 503",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });
});
