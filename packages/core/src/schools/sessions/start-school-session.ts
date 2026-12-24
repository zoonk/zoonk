import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { listGrants } from "../access/grants";
import { workInSchool } from "../access/work-in-school";
import { endSchoolSession } from "./end-school-session";
import { moveFamilySession } from "./move-family-session";
import { recordAccess } from "./record-access";
import { digestToken, readSchoolSessionToken } from "./school-session-token";

/** 30 days, on a device of their own. */
const OWN_DEVICE_MS = 2_592_000_000;
const TOKEN_BYTES = 32;

export type StartedSchoolSession =
  | { endsAt: Date; status: "ready"; token: string }
  /** An adult is signed in on this browser. Their session ends first, on every address that has it. */
  | { status: "adultSignedIn" }
  | { status: "notFound" };

function getEndOfDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  const next = new Date(`${addIsoDays({ day: getIsoDay({ now, timeZone }), days: 1 })}T00:00:00Z`);
  return new Date(next.getTime() - getTimeZoneOffsetMs({ date: next, timeZone }));
}

async function hasAdult(): Promise<boolean> {
  const session = await getSession();
  return session !== null && !session.user.isAnonymous;
}

function makeToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** For whoever checked the student's card, or their number and pictures. Nothing is checked again here. */
export async function startStudentSession({
  isSharedDevice,
  keyId,
  personId,
  schoolId,
}: {
  /** On a shared one it ends with the school's day. */
  isSharedDevice: boolean;
  keyId: string;
  personId: string;
  schoolId: string;
}): Promise<StartedSchoolSession> {
  if (await hasAdult()) {
    return { status: "adultSignedIn" };
  }

  const now = new Date();
  const id = randomUUID();

  const started = await workInSchool(schoolId, async ({ db, school }) => {
    const caller = { kind: "student" as const, places: [{ keyId, personId, schoolId }] };
    const grants = await listGrants({ caller, db, now, schools: [school] });

    if (grants.length === 0) {
      return null;
    }

    const endsAt = isSharedDevice
      ? getEndOfDay({ now, timeZone: school.timeZone })
      : new Date(now.getTime() + OWN_DEVICE_MS);

    const token = makeToken();

    await db.schoolSession.createMany({
      data: { endsAt, id, keyId, kind: "student", personId, tokenDigest: digestToken(token) },
    });

    return { endsAt, status: "ready" as const, token };
  });

  if (!started) {
    return { status: "notFound" };
  }

  // Whoever was in on this device is out, so nobody's answers are saved as somebody else's.
  await endSchoolSession();
  await recordAccess({ id, personId, request: await headers() });
  return started;
}

/** The phone or address somebody proved is theirs, at one school. */
export type ProvenContact = { contactId: string; schoolId: string };

/**
 * For whoever checked a code sent to that phone or address, at each school that has it. Each proof gets a token of
 * its own, and what the device proved before comes along.
 */
export async function startFamilySession(
  contacts: readonly ProvenContact[],
): Promise<StartedSchoolSession> {
  if (await hasAdult()) {
    return { status: "adultSignedIn" };
  }

  const token = makeToken();
  const request = await headers();
  const earlier = readSchoolSessionToken(request);
  const endsAt = new Date(Date.now() + OWN_DEVICE_MS);

  const started = await Promise.all(
    contacts.map(({ contactId, schoolId }) =>
      workInSchool(schoolId, async ({ db }) => {
        const contact = await db.contact.findUnique({ where: { id: contactId, stoppedAt: null } });

        if (!contact) {
          return null;
        }

        const id = randomUUID();
        const own = { kind: "family" as const, personId: contact.personId };

        if (earlier) {
          await db.schoolSession.deleteMany({
            where: { ...own, tokenDigest: digestToken(earlier) },
          });
        }

        await db.schoolSession.createMany({
          data: { ...own, contactId, endsAt, id, tokenDigest: digestToken(token) },
        });

        return { id, personId: contact.personId };
      }),
    ),
  );

  const sessions = started.filter((session) => session !== null);

  if (sessions.length === 0) {
    return { status: "notFound" };
  }

  await Promise.all(sessions.map((session) => recordAccess({ ...session, request })));

  if (earlier) {
    await moveFamilySession({ from: earlier, to: token });
  }

  return { endsAt, status: "ready", token };
}
