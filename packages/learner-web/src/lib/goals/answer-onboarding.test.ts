import { afterEach, describe, expect, it, vi } from "vitest";

type SessionRead = { data: { session: { token: string } } };

const getSession = vi.hoisted(() => vi.fn<() => Promise<SessionRead>>());

// Hold the auth network boundary so the deadline can expire before it answers.
vi.mock("@zoonk/auth/client/guest", () => ({ authClient: { getSession } }));

const answer = {
  goalId: "goal",
  input: { level: null, question: "level" },
  tailor: false,
} as const;

describe("saving an onboarding answer with a deadline", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    getSession.mockReset();
  });

  it("times out a stalled session read and never sends that answer when the read returns", async () => {
    vi.resetModules();
    const { answerOnboarding } = await import("./answer-onboarding");
    const deadline = new AbortController();
    const startDeadline = vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(deadline.signal);
    const session = Promise.withResolvers<SessionRead>();
    const reading = Promise.withResolvers<null>();

    getSession.mockImplementationOnce(() => {
      reading.resolve(null);
      return session.promise;
    });

    vi.stubGlobal("document", { documentElement: { lang: "en" } });
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
    vi.stubGlobal("fetch", send);

    const saving = answerOnboarding(answer);
    await reading.promise;

    expect(startDeadline).toHaveBeenCalledExactlyOnceWith(15_000);

    deadline.abort();

    await expect(saving).resolves.toStrictEqual({ status: "failed" });

    getSession.mockResolvedValueOnce({ data: { session: { token: "current" } } });
    await answerOnboarding(answer);

    expect(send).toHaveBeenCalledOnce();

    session.resolve({ data: { session: { token: "late" } } });
    await session.promise;
    await answerOnboarding(answer);

    expect(send).toHaveBeenCalledTimes(2);

    expect(send).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer current" }),
      }),
    );
  });

  it("keeps the limit that refused an answer, since answering again can't pass it", async () => {
    vi.resetModules();
    const { answerOnboarding } = await import("./answer-onboarding");

    getSession.mockResolvedValue({ data: { session: { token: "session" } } });
    vi.stubGlobal("document", { documentElement: { lang: "en" } });

    const limit = { period: "day", resource: "aiSpend", tier: "free" };
    const error = { code: "USAGE_LIMIT_REACHED", details: { limit }, message: "Limit reached" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error }, { status: 402 })));

    await expect(answerOnboarding(answer)).resolves.toStrictEqual({
      limit: { period: "day", status: "limitReached", tier: "free" },
      status: "refused",
    });
  });

  it("treats a stalled error response body as a failed save that can be retried", async () => {
    vi.resetModules();
    const { answerOnboarding } = await import("./answer-onboarding");
    const deadline = new AbortController();
    const startDeadline = vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    const reading = Promise.withResolvers<null>();

    getSession.mockResolvedValue({ data: { session: { token: "session" } } });
    vi.stubGlobal("document", { documentElement: { lang: "en" } });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, { signal }: RequestInit) => {
        const body = new ReadableStream({
          pull(controller) {
            signal?.addEventListener("abort", () => controller.error(signal.reason), {
              once: true,
            });

            reading.resolve(null);
          },
        });

        return new Response(body, { status: 400 });
      }),
    );

    const saving = answerOnboarding(answer);
    await reading.promise;
    deadline.abort();

    await expect(saving).resolves.toStrictEqual({ status: "failed" });
    expect(startDeadline).toHaveBeenCalledExactlyOnceWith(15_000);
  });
});
