import "server-only";
import { db, eq, matching, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { getSchoolCaller } from "../access/who";
import { digestToken, readSchoolSessionToken } from "./school-session-token";

/** Ends this device's session, whoever it proved it was. */
export async function endSchoolSession(): Promise<void> {
  const token = readSchoolSessionToken(await headers());

  if (token) {
    await db
      .delete(tables.schoolSessions)
      .where(eq(tables.schoolSessions.tokenDigest, digestToken(token)));
  }
}

/** Ends every session of whoever this is, on every device: a lost phone opens nothing anymore. */
export async function endEverySession(): Promise<boolean> {
  const caller = await getSchoolCaller();

  if (!caller) {
    return false;
  }

  await (caller.kind === "adult"
    ? db.delete(tables.sessions).where(eq(tables.sessions.userId, caller.userId))
    : db
        .delete(tables.schoolSessions)
        .where(
          matching.schoolSessions({
            OR: caller.places.map(({ personId, schoolId }) => ({ personId, schoolId })),
          }),
        ));

  return true;
}

/** Sessions past their end already open nothing. This only takes them out. */
export async function purgeEndedSchoolSessions(now: Date): Promise<number> {
  const count =
    (await db.delete(tables.schoolSessions).where(matching.schoolSessions({ endsAt: { lt: now } })))
      .rowCount ?? 0;

  return count;
}
