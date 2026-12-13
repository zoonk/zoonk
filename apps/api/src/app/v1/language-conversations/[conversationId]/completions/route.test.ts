import { completeLanguageConversation } from "@zoonk/core/language/conversations/complete-language-conversation";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST as completeConversation } from "./route";

vi.mock("@zoonk/core/language/conversations/complete-language-conversation", () => ({
  completeLanguageConversation: vi.fn(),
}));

describe("POST /v1/language-conversations/{conversationId}/completions", () => {
  it("answers a review that couldn't start as retryable, reported once with its error", async () => {
    const sent = recordFailureReports();
    const conversationId = crypto.randomUUID();
    const failure = new Error("Queue unavailable");

    vi.mocked(completeLanguageConversation).mockResolvedValueOnce({
      error: failure,
      status: "retryable",
    });

    const response = await completeConversation(
      new NextRequest(`http://localhost/v1/language-conversations/${conversationId}/completions`, {
        body: JSON.stringify({
          connectionId: crypto.randomUUID(),
          spokenSeconds: 0,
          turns: [],
          usedHelp: false,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      }),
      { params: Promise.resolve({ conversationId }) },
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "CALL_RETRYABLE" } });

    expect(sent).toStrictEqual([
      {
        error: failure,
        key: "POST /v1/language-conversations/[conversationId]/completions 503",
        operation: "API request answered with a server error",
        tags: undefined,
      },
    ]);
  });
});
