import "server-only";
import { executeSql, prisma, sql } from "@zoonk/db";

/**
 * A rotated refresh token stays until it expires: presenting one again is how the OAuth provider
 * spots a stolen login. The two deletes run one after the other because deleting a refresh token
 * also deletes the access tokens issued with it.
 */
async function purgeExpiredOauthTokens(now: Date): Promise<number> {
  const accessTokens = await prisma.orm.public.OauthAccessToken.where((row) =>
    row.expiresAt.lt(now),
  ).deleteAndCount();

  const refreshTokens = await prisma.orm.public.OauthRefreshToken.where((row) =>
    row.expiresAt.lt(now),
  ).deleteAndCount();

  return accessTokens + refreshTokens;
}

export async function purgeExpiredAuthRecords(): Promise<{
  oauthRecordsPurged: number;
  recordsPurged: number;
  sessionsPurged: number;
}> {
  const now = new Date();

  const [sessions, recordsPurged, deviceCodes, oauthTokensPurged] = await Promise.all([
    prisma.orm.public.Session.where((row) => row.expiresAt.lt(now)).deleteAndCount(),
    executeSql(sql`
      DELETE FROM access_records
      WHERE created_at < ${now}::timestamp - INTERVAL '6 months'
    `),
    prisma.orm.public.DeviceCode.where((row) => row.expiresAt.lt(now)).deleteAndCount(),
    purgeExpiredOauthTokens(now),
  ]);

  return {
    oauthRecordsPurged: deviceCodes + oauthTokensPurged,
    recordsPurged,
    sessionsPurged: sessions,
  };
}
