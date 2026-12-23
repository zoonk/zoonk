import "server-only";
import { randomBytes } from "node:crypto";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { listGrants } from "../access/grants";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { readDeliveryLink } from "./delivery-link";
import { digestToken, readSchoolSessionToken } from "./school-session-token";

/** 30 days, on a device of their own. */
const OWN_DEVICE_MS = 2_592_000_000;
const TOKEN_BYTES = 32;

export type StartedSchoolSession =
  | { endsAt: Date; status: "ready"; token: string }
  /** An adult is signed in on this browser. Their session ends first, on every address that has it. */
  | { status: "adultSignedIn" }
  | { status: "notFound" };

type NewSession = {
  contactId?: string;
  deliveryId?: string;
  endsAt: Date;
  keyId?: string;
  kind: "family" | "student";
  personId: string;
};

function getEndOfDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  const next = new Date(`${addIsoDays({ day: getIsoDay({ now, timeZone }), days: 1 })}T00:00:00Z`);
  return new Date(next.getTime() - getTimeZoneOffsetMs({ date: next, timeZone }));
}

async function hasAdult(): Promise<boolean> {
  const session = await getSession();
  return session !== null && !session.user.isAnonymous;
}

/** A family's device adds each person it proves to what it has. A student's is one person, and new. */
async function pickToken(kind: NewSession["kind"], db: SchoolsDb): Promise<string> {
  const current = kind === "family" ? readSchoolSessionToken(await headers()) : null;

  const students = current
    ? await db.schoolSession.count({
        where: { kind: "student", tokenDigest: digestToken(current) },
      })
    : 1;

  return current && students === 0 ? current : randomBytes(TOKEN_BYTES).toString("base64url");
}

async function save(db: SchoolsDb, session: NewSession): Promise<StartedSchoolSession> {
  const token = await pickToken(session.kind, db);
  const tokenDigest = digestToken(token);
  const { deliveryId = null, personId } = session;

  // A proven contact opens the rest, so a link opened later never takes that back.
  const kept = deliveryId
    ? await db.schoolSession.count({ where: { deliveryId: null, personId, tokenDigest } })
    : 0;

  if (kept === 0) {
    await db.schoolSession.deleteMany({ where: { personId, tokenDigest } });
    await db.schoolSession.createMany({ data: { ...session, tokenDigest } });
  }

  return { endsAt: session.endsAt, status: "ready", token };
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

  const started = await workInSchool(schoolId, async ({ db, school }) => {
    const caller = { kind: "student" as const, places: [{ personId, schoolId }] };
    const grants = await listGrants({ caller, db, now, schools: [school] });

    if (grants.length === 0) {
      return null;
    }

    const endsAt = isSharedDevice
      ? getEndOfDay({ now, timeZone: school.timeZone })
      : new Date(now.getTime() + OWN_DEVICE_MS);

    return save(db, { endsAt, keyId, kind: "student", personId });
  });

  return started ?? { status: "notFound" };
}

/** For whoever checked a code sent to that phone or address. */
export async function startFamilySession({
  contactId,
  schoolId,
}: {
  contactId: string;
  schoolId: string;
}): Promise<StartedSchoolSession> {
  if (await hasAdult()) {
    return { status: "adultSignedIn" };
  }

  const started = await workInSchool(schoolId, async ({ db }) => {
    const contact = await db.contact.findUnique({ where: { id: contactId } });
    const endsAt = new Date(Date.now() + OWN_DEVICE_MS);

    return contact && save(db, { contactId, endsAt, kind: "family", personId: contact.personId });
  });

  return started ?? { status: "notFound" };
}

/** A message's own link. It opens that message for its person and nothing else, wherever it's forwarded. */
export async function startLinkSession(link: string): Promise<StartedSchoolSession> {
  const opened = readDeliveryLink(link);

  if (!opened) {
    return { status: "notFound" };
  }

  if (await hasAdult()) {
    return { status: "adultSignedIn" };
  }

  const { deliveryId, schoolId } = opened;

  const started = await workInSchool(schoolId, async ({ db }) => {
    const delivery = await db.messageDelivery.findUnique({ where: { id: deliveryId } });
    const endsAt = new Date(Date.now() + OWN_DEVICE_MS);

    return (
      delivery && save(db, { deliveryId, endsAt, kind: "family", personId: delivery.personId })
    );
  });

  return started ?? { status: "notFound" };
}
