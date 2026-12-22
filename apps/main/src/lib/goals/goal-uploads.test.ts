import { afterEach, describe, expect, it, vi } from "vitest";
import { attachGoalFile } from "./goal-uploads";

vi.mock("@zoonk/learner-web/lib/workflow/auth-headers", () => ({
  getWorkflowAuthHeaders: async () => ({}),
  readBrowserSession: async () => ({ data: { user: { id: "learner", isAnonymous: false } } }),
}));

const file = new File(["notes"], "notes.txt", { type: "text/plain" });
const language = "en";

function signed() {
  const delegationToken = `${btoa(JSON.stringify({ storeId: "store_sample" }))}.test`;

  return Response.json({
    presignedUrlPayload: {
      delegationToken,
      params: { "vercel-blob-ttl-days": "1" },
      signature: "test",
    },
    type: "blob.generate-presigned-url",
  });
}

describe("a file attached to a goal", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["day", "rolling30Days"])(
    "reports the %s refusal from the only signing request",
    async (period) => {
      const limit = { availableAt: "2026-12-15T13:00:00Z", period, tier: "free" };

      const request = vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { error: { code: "USAGE_LIMIT_REACHED", details: { limit } } },
            { status: 402 },
          ),
        );

      vi.stubGlobal("fetch", request);

      await expect(attachGoalFile({ file, language })).resolves.toMatchObject({
        ...limit,
        status: "limitReached",
      });

      expect(request).toHaveBeenCalledOnce();
    },
  );

  it("skips signing oversized and unsupported files so the next valid upload still fits", async () => {
    const source = { id: "notes", readStatus: "readable", title: file.name };

    const request = vi
      .fn()
      .mockResolvedValueOnce(signed())
      .mockResolvedValueOnce(new Response(null))
      .mockResolvedValueOnce(Response.json({ source }));

    vi.stubGlobal("fetch", request);

    const book = new File([new Uint8Array(20 * 1024 * 1024 + 1)], "Book.pdf", {
      type: "application/pdf",
    });

    const clip = new File(["clip"], "clip.mp4", { type: "video/mp4" });

    await expect(
      Promise.all([book, book, clip].map((picked) => attachGoalFile({ file: picked, language }))),
    ).resolves.toStrictEqual([
      { status: "unsupported" },
      { status: "unsupported" },
      { status: "unsupported" },
    ]);

    expect(request).not.toHaveBeenCalled();

    await expect(attachGoalFile({ file, language })).resolves.toStrictEqual({
      onboardingMissions: null,
      source,
      status: "attached",
    });

    expect(request).toHaveBeenCalledTimes(3);
  });

  it("registers the signed private file with its goal only after storage accepts it", async () => {
    const source = { id: "notes", readStatus: "reading", title: file.name };

    const request = vi
      .fn()
      .mockResolvedValueOnce(signed())
      .mockResolvedValueOnce(new Response(null))
      .mockResolvedValueOnce(Response.json({ source }));

    vi.stubGlobal("fetch", request);

    await expect(attachGoalFile({ file, goalId: "goal", language })).resolves.toStrictEqual({
      onboardingMissions: null,
      source,
      status: "attached",
    });

    const [sign, upload, register] = request.mock.calls;
    const { pathname } = JSON.parse(sign?.[1].body).payload;

    expect(new URL(upload?.[0]).searchParams.get("pathname")).toBe(pathname);

    expect(upload?.[1]).toMatchObject({
      body: file,
      headers: { "x-vercel-blob-access": "private" },
      method: "PUT",
    });

    expect(JSON.parse(register?.[1].body)).toMatchObject({
      goalId: "goal",
      kind: "file",
      pathname,
    });
  });

  it("does not sign again or register after a permanent storage refusal", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(signed())
      .mockResolvedValueOnce(new Response(null, { status: 403 }));

    vi.stubGlobal("fetch", request);

    await expect(attachGoalFile({ file, language })).resolves.toStrictEqual({ status: "failed" });
    expect(request).toHaveBeenCalledTimes(2);
  });
});
