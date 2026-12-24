import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { listGrants } from "../access/grants";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { readDeliveryLink } from "./delivery-link";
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

type FamilyProof = { contactId?: string; deliveryId?: string; personId: string };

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

/**
 * Each proof gets a token of its own, and the device's earlier ones come along. A link never takes back what
 * the same person already proved with a code.
 */
async function startFamily({
  find,
  schoolId,
}: {
  find: (db: SchoolsDb) => Promise<FamilyProof | null>;
  schoolId: string;
}): Promise<StartedSchoolSession> {
  if (await hasAdult()) {
    return { status: "adultSignedIn" };
  }

  const token = makeToken();
  const request = await headers();
  const earlier = readSchoolSessionToken(request);
  const id = randomUUID();
  const endsAt = new Date(Date.now() + OWN_DEVICE_MS);

  const started = await workInSchool(schoolId, async ({ db }) => {
    const found = await find(db);

    if (!found) {
      return null;
    }

    const same = {
      kind: "family" as const,
      personId: found.personId,
      tokenDigest: earlier ? digestToken(earlier) : "",
    };

    const proven = await db.schoolSession.count({
      where: { ...same, deliveryId: null, endsAt: { gt: new Date() } },
    });

    if (!found.deliveryId || proven === 0) {
      await db.schoolSession.deleteMany({ where: same });

      await db.schoolSession.createMany({
        data: { ...found, endsAt, id, kind: "family", tokenDigest: digestToken(token) },
      });
    }

    return found;
  });

  if (!started) {
    return { status: "notFound" };
  }

  await recordAccess({ id, personId: started.personId, request });

  if (earlier) {
    await moveFamilySession({ from: earlier, to: token });
  }

  return { endsAt, status: "ready", token };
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

  await recordAccess({ id, personId, request: await headers() });
  return started;
}

/** For whoever checked a code sent to that phone or address. */
export function startFamilySession({
  contactId,
  schoolId,
}: {
  contactId: string;
  schoolId: string;
}): Promise<StartedSchoolSession> {
  return startFamily({
    find: async (db) => {
      const contact = await db.contact.findUnique({ where: { id: contactId } });
      return contact && { contactId, personId: contact.personId };
    },
    schoolId,
  });
}

/** A message's own link. It opens that message for its person and nothing else, wherever it's forwarded. */
export async function startLinkSession(link: string): Promise<StartedSchoolSession> {
  const opened = readDeliveryLink(link);

  if (!opened) {
    return { status: "notFound" };
  }

  const { deliveryId, schoolId } = opened;

  return startFamily({
    find: async (db) => {
      const delivery = await db.messageDelivery.findUnique({ where: { id: deliveryId } });
      return delivery && { deliveryId, personId: delivery.personId };
    },
    schoolId,
  });
}
