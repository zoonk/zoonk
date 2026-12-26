import "server-only";
import { db, matching, sql, tables } from "@zoonk/db";
import { forgetSent } from "../schools/messages/reply-keys";
import { purgeEndedSchoolSessions } from "../schools/sessions/end-school-session";

/**
 * A rotated refresh token stays until it expires: presenting one again is how the OAuth provider
 * spots a stolen login. The two deletes run one after the other because deleting a refresh token
 * also deletes the access tokens issued with it.
 */
async function purgeExpiredOauthTokens(now: Date): Promise<number> {
  const accessTokens = await db
    .delete(tables.oauthAccessTokens)
    .where(matching.oauthAccessTokens({ expiresAt: { lt: now } }));

  const refreshTokens = await db
    .delete(tables.oauthRefreshTokens)
    .where(matching.oauthRefreshTokens({ expiresAt: { lt: now } }));

  return (accessTokens.rowCount ?? 0) + (refreshTokens.rowCount ?? 0);
}

export async function purgeExpiredAuthRecords(): Promise<{
  oauthRecordsPurged: number;
  recordsPurged: number;
  sessionsPurged: number;
}> {
  const now = new Date();

  const [sessions, recordsPurged, deviceCodes, oauthTokensPurged, schoolSessions] =
    await Promise.all([
      db.delete(tables.sessions).where(matching.sessions({ expiresAt: { lt: now } })),
      db
        .execute<never>(sql`
      DELETE FROM access_records
      WHERE created_at < ${now}::timestamp - INTERVAL '6 months'
    `)
        .then(({ rowCount }) => rowCount ?? 0),
      db.delete(tables.deviceCodes).where(matching.deviceCodes({ expiresAt: { lt: now } })),
      purgeExpiredOauthTokens(now),
      purgeEndedSchoolSessions(now),
      forgetSent(now),
    ]);

  return {
    oauthRecordsPurged: (deviceCodes.rowCount ?? 0) + oauthTokensPurged,
    recordsPurged,
    sessionsPurged: (sessions.rowCount ?? 0) + schoolSessions,
  };
}
