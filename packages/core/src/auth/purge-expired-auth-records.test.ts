import { randomUUID } from "node:crypto";
import { CLI_CLIENT_ID, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { purgeExpiredAuthRecords } from "./purge-expired-auth-records";

describe(purgeExpiredAuthRecords, () => {
  afterEach(() => vi.useRealTimers());

  it("deletes expired sessions and preserves sessions expiring at or after now", async () => {
    const now = new Date("2020-08-31T12:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);

    const user = await prisma.orm.public.User.create({
      email: `${randomUUID()}@example.test`,
      name: "Retention",
    });

    const sessions = await Promise.all(
      [-1, 0, 1].map((offset) =>
        prisma.orm.public.Session.create({
          expiresAt: new Date(now.getTime() + offset),
          token: randomUUID(),
          userId: user.id,
        }),
      ),
    );

    await purgeExpiredAuthRecords();

    await expect(
      prisma.orm.public.Session.where({ userId: user.id })
        .orderBy((row) => row.expiresAt.asc())
        .all(),
    ).resolves.toStrictEqual(sessions.slice(1));
  });

  it("deletes expired CLI tokens and device codes, keeping rotated tokens until they expire", async () => {
    const now = new Date("2020-08-31T12:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);

    const user = await prisma.orm.public.User.create({
      email: `${randomUUID()}@example.test`,
      name: "Retention",
    });

    const tokenAt = (offset: number) => ({
      clientId: CLI_CLIENT_ID,
      expiresAt: new Date(now.getTime() + offset),
      scopes: [STAFF_READ_SCOPE],
      token: randomUUID(),
      userId: user.id,
    });

    const [, rotated, live] = await Promise.all([
      prisma.orm.public.OauthRefreshToken.create(tokenAt(-1)),
      prisma.orm.public.OauthRefreshToken.create({ ...tokenAt(0), revoked: now, rotatedAt: now }),
      prisma.orm.public.OauthRefreshToken.create(tokenAt(1)),
    ]);

    const [, liveAccess] = await Promise.all([
      prisma.orm.public.OauthAccessToken.create({ ...tokenAt(-1), refreshId: live.id }),
      prisma.orm.public.OauthAccessToken.create({ ...tokenAt(0), refreshId: live.id }),
    ]);

    const deviceCodes = await Promise.all(
      [-1, 0].map((offset) =>
        prisma.orm.public.DeviceCode.create({
          deviceCode: randomUUID(),
          expiresAt: new Date(now.getTime() + offset),
          status: "pending",
          userCode: randomUUID(),
        }),
      ),
    );

    await purgeExpiredAuthRecords();

    const [refreshTokens, accessTokens, remainingCodes] = await Promise.all([
      prisma.orm.public.OauthRefreshToken.where({ userId: user.id })
        .orderBy((row) => row.expiresAt.asc())
        .all(),
      prisma.orm.public.OauthAccessToken.where({ userId: user.id }).all(),
      prisma.orm.public.DeviceCode.where((row) =>
        row.id.in(deviceCodes.map((code) => code.id)),
      ).all(),
    ]);

    expect(refreshTokens.map((token) => token.id)).toStrictEqual([rotated.id, live.id]);
    expect(accessTokens.map((token) => token.id)).toStrictEqual([liveAccess.id]);
    expect(remainingCodes.map((code) => code.id)).toStrictEqual([deviceCodes[1]?.id]);
  });

  it("retains six calendar months including the exact boundary at a short month end", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2020-08-31T12:00:00Z"));
    const userId = randomUUID();
    const boundary = new Date("2020-02-29T12:00:00Z");

    const records = await Promise.all(
      [-1, 0, 1].map((offset) =>
        prisma.orm.public.AccessRecord.create({
          createdAt: new Date(boundary.getTime() + offset),
          id: randomUUID(),
          ipAddress: "203.0.113.1",
          userId,
        }),
      ),
    );

    await purgeExpiredAuthRecords();

    await expect(
      prisma.orm.public.AccessRecord.where({ userId })
        .orderBy((row) => row.createdAt.asc())
        .all(),
    ).resolves.toStrictEqual(records.slice(1));
  });
});
