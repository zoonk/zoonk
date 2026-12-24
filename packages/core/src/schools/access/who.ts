import "server-only";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { MESSAGE_LINK_HEADER } from "../sessions/message-link-header";
import { type SchoolSessionRow, readSchoolSession } from "../sessions/read-school-session";

/** One person this caller is at one school. */
type SchoolPlace = {
  /** The one message a link opened, which is then all they may reach. */
  deliveryId?: string | null;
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
        places: rows.map(({ keyId, personId, schoolId }) => ({ keyId, personId, schoolId })),
      }
    : null;
}

async function getAdult(): Promise<SchoolCaller | null> {
  const account = await getSession();

  if (!account || account.user.isAnonymous) {
    return null;
  }

  // The cookie can outlive a session by an hour, so the row decides.
  const [session, places] = await Promise.all([
    prisma.session.findUnique({
      select: {
        expiresAt: true,
        impersonatedBy: true,
        user: { select: { banned: true } },
        userId: true,
      },
      where: { id: account.session.id },
    }),
    prisma.schoolLogin.findMany({
      select: { personId: true, schoolId: true },
      where: { userId: account.user.id },
    }),
  ]);

  const isLive =
    session &&
    session.userId === account.user.id &&
    session.expiresAt > new Date() &&
    !session.impersonatedBy &&
    !session.user.banned;

  return isLive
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
