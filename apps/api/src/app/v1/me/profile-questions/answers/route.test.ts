import { describe, expect, it, vi } from "vitest";
import { POST as answer } from "./route";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

function answerTools(picks: string[]) {
  return answer(
    new Request("http://localhost/v1/me/profile-questions/answers", {
      body: JSON.stringify({ answer: { picks }, question: "tools" }),
      method: "POST",
    }),
  );
}

describe("POST /v1/me/profile-questions/answers", () => {
  it("refuses an answer containing an overlong tool name", async () => {
    const response = await answerTools(["x".repeat(121)]);

    expect(response.status).toBe(422);
  });
});
