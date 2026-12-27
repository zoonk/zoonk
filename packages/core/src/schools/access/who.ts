import "server-only";
import { db } from "@zoonk/db";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { MESSAGE_LINK_HEADER } from "../sessions/message-link-header";
import { type SchoolSessionRow, readSchoolSession } from "../sessions/read-school-session";

/** One person this caller is at one school. */
type SchoolPlace = {
  /** The one message a link opened, which is then all they may reach. */
  deliveryId?: string | null;
  /** The email of their own a student got in with, which does the same as a key. */
  emailId?: string | null;
  /** The key a student got in with, which keeps them in only while it would let them in. */
  keyId?: string | null;
  personId: string;
  schoolId: string;
};

export type SchoolCaller =
  | { kind: "adult"; places: SchoolPlace[]; sessionId: string; userId: string }
  | { kind: "family" | "student"; places: SchoolPlace[] };

function toCaller(rows: SchoolSessionRow[]): SchoolCaller | null {
  const [first] = rows;
  const isMixed = rows.some(({ kind }) => kind !== first?.kind);

  return first && !isMixed
    ? {
        kind: first.kind,
        places: rows.map(({ emailId, keyId, personId, schoolId }) => ({
          emailId,
          keyId,
          personId,
          schoolId,
        })),
      }
    : null;
}

async function getAdult(): Promise<SchoolCaller | null> {
  const account = await getSession();

  if (!account || account.user.isAnonymous) {
    return null;
  }

  // The cookie can outlive a session by an hour, so the row decides.
  const [live, places] = await Promise.all([
    db.query.sessions.findFirst({
      columns: { id: true },
      where: {
        expiresAt: { gt: new Date() },
        id: account.session.id,
        impersonatedBy: { isNull: true },
        user: { OR: [{ banned: { isNull: true } }, { banned: false }] },
        userId: account.user.id,
      },
    }),
    db.query.schoolLogins.findMany({
      columns: { personId: true, schoolId: true },
      where: { userId: account.user.id },
    }),
  ]);

  return live
    ? { kind: "adult", places, sessionId: account.session.id, userId: account.user.id }
    : null;
}

/**
 * Who is asking, read fresh. A request that carries both an adult's session and a child's or a family's is
 * nobody's: on a shared computer, one of them is somebody else's.
 */
export async function getSchoolCaller(): Promise<SchoolCaller | null> {
  const request = await headers();

  // A message's link opens that message through `runByMessageLink`, and everything else is closed to it.
  if (request.has(MESSAGE_LINK_HEADER)) {
    return null;
  }

  const [adult, rows] = await Promise.all([getAdult(), readSchoolSession(request)]);
  const other = toCaller(rows);

  return adult && other ? null : (adult ?? other);
}
