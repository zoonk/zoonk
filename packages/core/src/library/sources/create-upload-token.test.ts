import { randomUUID } from "node:crypto";
import { issueSignedToken } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { getAllowance } from "../../entitlements/get-allowance";
import { createSourceUploadToken, isOwnUploadPathname } from "./create-upload-token";
import { GUEST_MAX_UPLOAD_BYTES } from "./guest-material-bounds";
import { MAX_SOURCE_UPLOAD_BYTES, SOURCE_UPLOAD_CONTENT_TYPES } from "./source-limits";

function uploadPathname(userId: string) {
  return `sources/${userId}/${randomUUID()}-edital.pdf`;
}

const SIGNED_TOKEN = {
  clientSigningToken: "client-signing-token",
  delegationToken: "delegation-token",
  validUntil: Date.now(),
};

describe(createSourceUploadToken, () => {
  beforeEach(() => {
    mockSession(null);
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    vi.mocked(issueSignedToken).mockResolvedValue(SIGNED_TOKEN);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("requires a signed-in learner", async () => {
    await expect(
      createSourceUploadToken({ pathname: "sources/x/file.pdf" }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("signs one upload to the learner's folder in the private store, for the supported types and size, that expires unless it's registered", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const pathname = `sources/${user.id}/edital.pdf`;

    await expect(createSourceUploadToken({ pathname })).resolves.toStrictEqual({
      status: "ready",
      token: SIGNED_TOKEN,
      urlOptions: { addRandomSuffix: false, allowOverwrite: false, ttlDays: 1 },
    });

    expect(issueSignedToken).toHaveBeenCalledExactlyOnceWith({
      allowedContentTypes: [...SOURCE_UPLOAD_CONTENT_TYPES],
      maximumSizeInBytes: MAX_SOURCE_UPLOAD_BYTES,
      operations: ["put"],
      pathname,
      storeId: "store_private",
      validUntil: expect.any(Number),
    });

    expect(vi.mocked(issueSignedToken).mock.calls[0]?.[0].validUntil).toBeGreaterThan(Date.now());
  });

  it("signs a private expiring sketch photo independently of a guest's material limit", async () => {
    const guest = await userFixture();
    mockGuestSession(guest.id);
    await usageRecordsFixture({ count: 2, kind: "upload", userId: guest.id });
    const pathname = `sources/${guest.id}/sketch-${randomUUID()}.jpg`;

    await expect(createSourceUploadToken({ pathname })).resolves.toMatchObject({
      status: "ready",
      urlOptions: { allowOverwrite: false, ttlDays: 1 },
    });

    expect(issueSignedToken).toHaveBeenCalledWith(
      expect.objectContaining({
        allowedContentTypes: ["image/jpeg"],
        maximumSizeInBytes: GUEST_MAX_UPLOAD_BYTES,
        pathname,
      }),
    );

    await expect(
      createSourceUploadToken({ pathname: uploadPathname(guest.id) }),
    ).resolves.toMatchObject({ status: "limitReached" });
  });

  it("holds each signed file against the cap without showing it as a completed upload", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const firstPathname = uploadPathname(user.id);
    const pathnames = [firstPathname, uploadPathname(user.id), uploadPathname(user.id)];

    const signed = await Promise.all(
      pathnames.map((pathname) => createSourceUploadToken({ pathname })),
    );

    expect(signed.map((result) => result.status)).toStrictEqual(["ready", "ready", "ready"]);

    await expect(
      createSourceUploadToken({ pathname: uploadPathname(user.id) }),
    ).resolves.toMatchObject({ status: "slowDown" });

    const allowance = await getAllowance();

    expect(allowance?.items.find((item) => item.kind === "upload")).toMatchObject({
      remaining: 3,
      usedLast30Days: 0,
      usedToday: 0,
      usedTotal: 0,
    });

    await expect(createSourceUploadToken({ pathname: firstPathname })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      prisma.usageRecord.count({ where: { kind: "upload", userId: user.id } }),
    ).resolves.toBe(3);

    expect(issueSignedToken).toHaveBeenCalledTimes(4);
  });

  it("returns the last upload if signing fails, but keeps an earlier sign of the same path", async () => {
    const user = await userFixture();
    mockSession(user.id);
    await usageRecordsFixture({ count: 2, kind: "upload", userId: user.id });
    const pathname = uploadPathname(user.id);
    const sign = () => createSourceUploadToken({ pathname });
    vi.mocked(issueSignedToken).mockRejectedValueOnce(new Error("Blob unavailable"));

    await expect(sign()).rejects.toThrow("Blob unavailable");

    const other = uploadPathname(user.id);

    await expect(createSourceUploadToken({ pathname: other })).resolves.toMatchObject({
      status: "ready",
    });

    vi.mocked(issueSignedToken).mockRejectedValueOnce(new Error("Blob unavailable"));

    await expect(createSourceUploadToken({ pathname: other })).rejects.toThrow("Blob unavailable");
    await expect(sign()).resolves.toMatchObject({ status: "slowDown" });
  });

  it("keeps a reissued token when the first signing of that path fails late", async () => {
    const user = await userFixture();
    mockSession(user.id);
    await usageRecordsFixture({ count: 2, kind: "upload", userId: user.id });
    const pathname = uploadPathname(user.id);
    const signing = Promise.withResolvers<null>();
    const finish = Promise.withResolvers<never>();

    vi.mocked(issueSignedToken).mockImplementationOnce(() => {
      signing.resolve(null);
      return finish.promise;
    });

    const first = createSourceUploadToken({ pathname });
    await signing.promise;

    await expect(createSourceUploadToken({ pathname })).resolves.toMatchObject({ status: "ready" });

    finish.reject(new Error("First signing failed"));

    await expect(first).rejects.toThrow("First signing failed");

    await expect(
      createSourceUploadToken({ pathname: uploadPathname(user.id) }),
    ).resolves.toMatchObject({ status: "slowDown" });

    expect(issueSignedToken).toHaveBeenCalledTimes(2);
  });

  it("makes a guest's abandoned uploads available again once their tokens expire", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const guest = await userFixture();
    mockGuestSession(guest.id);
    const sign = () => createSourceUploadToken({ pathname: uploadPathname(guest.id) });
    await Promise.all([sign(), sign()]);

    await expect(sign()).resolves.toMatchObject({ status: "slowDown" });

    vi.setSystemTime(Date.now() + 16 * 60_000);
    const allowance = await getAllowance();

    expect(allowance?.items.find((item) => item.kind === "upload")).toMatchObject({
      remaining: 2,
      usedLast30Days: 0,
      usedToday: 0,
      usedTotal: 0,
    });

    await expect(sign()).resolves.toMatchObject({ status: "ready" });
  });

  it("refuses another learner's folder", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    mockSession(user.id);

    await expect(
      createSourceUploadToken({ pathname: `sources/${other.id}/edital.pdf` }),
    ).resolves.toStrictEqual({ status: "invalidPathname" });

    expect(issueSignedToken).not.toHaveBeenCalled();
  });

  it("refuses a path that isn't ASCII before counting it, since Blob can't sign it", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await expect(
      createSourceUploadToken({ pathname: `sources/${user.id}/${randomUUID()}-한국사 프린트.pdf` }),
    ).resolves.toStrictEqual({ status: "invalidPathname" });

    expect(issueSignedToken).not.toHaveBeenCalled();
    await expect(prisma.usageRecord.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("refuses once today's or the rolling month's uploads are used up, saying which", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-15T12:00:00Z"));

    const [today, rollingMonth] = await Promise.all([userFixture(), userFixture()]);
    const earlierInWindow = new Date("2026-10-02T12:00:00Z");

    await Promise.all([
      usageRecordsFixture({ count: 3, kind: "upload", userId: today.id }),
      usageRecordsFixture({
        count: 10,
        createdAt: earlierInWindow,
        kind: "upload",
        userId: rollingMonth.id,
      }),
    ]);

    mockSession(today.id);

    await expect(
      createSourceUploadToken({ pathname: `sources/${today.id}/edital.pdf` }),
    ).resolves.toStrictEqual({
      limit: { limit: 3, period: "day", resource: "upload", tier: "free" },
      status: "limitReached",
    });

    mockSession(rollingMonth.id);

    await expect(
      createSourceUploadToken({ pathname: `sources/${rollingMonth.id}/edital.pdf` }),
    ).resolves.toMatchObject({
      limit: { period: "rolling30Days", tier: "free" },
      status: "limitReached",
    });

    expect(issueSignedToken).not.toHaveBeenCalled();
  });

  it("doesn't count yesterday's uploads or other usage", async () => {
    const user = await userFixture();
    const yesterday = new Date(Date.now() - 86_400_000 * 2);

    await Promise.all([
      usageRecordsFixture({ count: 3, createdAt: yesterday, kind: "upload", userId: user.id }),
      usageRecordsFixture({ count: 5, kind: "lessonStart", userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(
      createSourceUploadToken({ pathname: `sources/${user.id}/edital.pdf` }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("gives a guest two small uploads, so a blurry photo can be taken again", async () => {
    const guest = await userFixture();
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    mockGuestSession(guest.id);

    const sign = () => createSourceUploadToken({ pathname: uploadPathname(guest.id) });

    await expect(sign()).resolves.toMatchObject({ status: "ready" });
    await expect(sign()).resolves.toMatchObject({ status: "ready" });

    expect(issueSignedToken).toHaveBeenLastCalledWith(
      expect.objectContaining({ maximumSizeInBytes: GUEST_MAX_UPLOAD_BYTES }),
    );

    await expect(sign()).resolves.toMatchObject({ status: "slowDown" });
  });
});

describe(isOwnUploadPathname, () => {
  it("accepts a file in the learner's folder only", () => {
    expect(isOwnUploadPathname({ pathname: "sources/user-1/a.pdf", userId: "user-1" })).toBe(true);
    expect(isOwnUploadPathname({ pathname: "sources/user-1/", userId: "user-1" })).toBe(false);

    expect(
      isOwnUploadPathname({ pathname: "sources/user-1/../user-2/a.pdf", userId: "user-1" }),
    ).toBe(false);

    expect(isOwnUploadPathname({ pathname: "sources/user-10/a.pdf", userId: "user-1" })).toBe(
      false,
    );

    expect(isOwnUploadPathname({ pathname: "sources/user-1/notes/a.pdf", userId: "user-1" })).toBe(
      false,
    );

    expect(isOwnUploadPathname({ pathname: "sources/user-1/프린트.pdf", userId: "user-1" })).toBe(
      false,
    );

    expect(isOwnUploadPathname({ pathname: "sources/user-1/a\tb.pdf", userId: "user-1" })).toBe(
      false,
    );
  });
});
