import { randomUUID } from "node:crypto";
import { scheduleLiveCallDeadline } from "@/lib/live-call-deadline";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as arrangeEnd } from "./route";

vi.mock("@/lib/live-call-deadline", () => ({
  scheduleLiveCallDeadline: vi.fn(async () => ({ runId: "run-1" })),
}));

const CALL = { connectionId: randomUUID(), deadlineAt: "2031-01-02T12:06:00.000Z" };

function send({ body = CALL, secret }: { body?: unknown; secret?: string }) {
  return arrangeEnd(
    new Request("http://localhost/internal/live-call-deadline", {
      body: JSON.stringify(body),
      headers: secret ? { [FOLLOW_UP_SECRET_HEADER]: secret } : {},
      method: "POST",
    }),
  );
}

describe("POST /internal/live-call-deadline", () => {
  beforeEach(() => vi.stubEnv("APP_FOLLOW_UP_SECRET", "expected"));

  it("arranges a call's end for our own apps alone, and says when it couldn't", async () => {
    const refused = await Promise.all([
      send({}),
      send({ secret: "wrong" }),
      send({ body: { ...CALL, deadlineAt: "soon" }, secret: "expected" }),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual([401, 401, 400]);
    expect(scheduleLiveCallDeadline).not.toHaveBeenCalled();

    const arranged = await send({ secret: "expected" });

    expect(arranged.status).toBe(202);

    expect(scheduleLiveCallDeadline).toHaveBeenCalledExactlyOnceWith({
      connectionId: CALL.connectionId,
      deadlineAt: new Date(CALL.deadlineAt),
    });

    vi.mocked(scheduleLiveCallDeadline).mockRejectedValueOnce(new Error("No workflow started"));
    const failed = await send({ secret: "expected" });

    expect(failed.ok).toBe(false);
  });
});
