import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { type Filter, matching, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { headers } from "next/headers";
import { listGrants } from "../access/grants";
import { getMyAccount } from "../access/my-account";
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
  /** An adult is signed in on this device, by name. Their session ends first, on every address that has it. */
  | { name: string; status: "adultSignedIn" }
  | { status: "notFound" };

function getEndOfDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  const next = new Date(`${addIsoDays({ day: getIsoDay({ now, timeZone }), days: 1 })}T00:00:00Z`);
  return new Date(next.getTime() - getTimeZoneOffsetMs({ date: next, timeZone }));
}

function makeToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** What let a student in, which ends their session when it's taken back. */
type StudentOpener = { emailId: string } | { keyId: string };

/**
 * For whoever checked the student's card, their number and pictures, or a code sent to their own email. Nothing is
 * checked again here.
 */
export async function startStudentSession({
  isSharedDevice,
  personId,
  schoolId,
  ...opener
}: StudentOpener & {
  /** On a shared one it ends with the school's day. */
  isSharedDevice: boolean;
  personId: string;
  schoolId: string;
}): Promise<StartedSchoolSession> {
  const adult = await getMyAccount();

  if (adult) {
    return { name: adult.name, status: "adultSignedIn" };
  }

  const now = new Date();
  const id = randomUUID();

  const started = await workInSchool(schoolId, async ({ db, school }) => {
    const caller = { kind: "student" as const, places: [{ ...opener, personId, schoolId }] };
    const grants = await listGrants({ caller, db, now, schools: [school] });

    if (grants.length === 0) {
      return null;
    }

    const endsAt = isSharedDevice
      ? getEndOfDay({ now, timeZone: school.timeZone })
      : new Date(now.getTime() + OWN_DEVICE_MS);

    const token = makeToken();

    await db
      .insert(tables.schoolSessions)
      .values({
        ...opener,
        endsAt,
        id,
        kind: "student",
        personId,
        tokenDigest: digestToken(token),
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
  const adult = await getMyAccount();

  if (adult) {
    return { name: adult.name, status: "adultSignedIn" };
  }

  const token = makeToken();
  const request = await headers();
  const earlier = readSchoolSessionToken(request);
  const endsAt = new Date(Date.now() + OWN_DEVICE_MS);

  const started = await Promise.all(
    contacts.map(({ contactId, schoolId }) =>
      workInSchool(schoolId, async ({ db }) => {
        const contact = await db.query.contacts.findFirst({
          where: { id: contactId, stoppedAt: { isNull: true } },
        });

        if (!contact) {
          return null;
        }

        const id = randomUUID();

        const own = {
          kind: "family",
          personId: contact.personId,
        } satisfies Filter<"schoolSessions">;

        if (earlier) {
          await db
            .delete(tables.schoolSessions)
            .where(matching.schoolSessions({ ...own, tokenDigest: digestToken(earlier) }));
        }

        await db
          .insert(tables.schoolSessions)
          .values({ ...own, contactId, endsAt, id, tokenDigest: digestToken(token) });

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
