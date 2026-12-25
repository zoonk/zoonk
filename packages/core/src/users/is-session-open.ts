import "server-only";
import { db, matching, tables } from "@zoonk/db";

/** Asks the database, because a browser's own copy of its session lasts up to an hour after it's closed. */
export async function isSessionOpen(sessionId: string): Promise<boolean> {
  const open = await db.$count(
    tables.sessions,
    matching.sessions({ expiresAt: { gt: new Date() }, id: sessionId }),
  );

  return open > 0;
}
