import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { digestToken } from "./school-session-token";

/**
 * Takes what a family's device had already proven, at any school, to its new token. The old one stops
 * working, so a token somebody else put on the device never learns what it proves next.
 */
export async function moveFamilySession({ from, to }: { from: string; to: string }): Promise<void> {
  await db
    .update(tables.schoolSessions)
    .set({ tokenDigest: digestToken(to) })
    .where(
      matching.schoolSessions({
        endsAt: { gt: new Date() },
        kind: "family",
        tokenDigest: digestToken(from),
      }),
    );
}
