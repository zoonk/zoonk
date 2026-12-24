import "server-only";
import { type ChangeCapability } from "./define-school-capability";
import { findAllowed, toAsked } from "./find-allowed";
import { type OpenedSchools, type SchoolsDb } from "./in-schools";
import { type SchoolReader } from "./reader";
import { holdForOffice } from "./receipts";
import { NOT_FOUND, type Outcome } from "./school-answer";
import { type SchoolTarget } from "./targets";

/** How long a phone keeps what it couldn't send: two days. */
const QUEUE_MS = 172_800_000;

/** What a role that has just ended would have let through. Null for anything else. */
export async function findLate({
  capability,
  db,
  now,
  reader,
  target,
}: {
  capability: ChangeCapability;
  db: SchoolsDb;
  now: Date;
  reader: SchoolReader;
  target: SchoolTarget;
}) {
  if (!capability.fromQueue) {
    return null;
  }

  const endedAfter = new Date(now.getTime() - QUEUE_MS);
  const asked = toAsked(capability);
  const found = await findAllowed({ asked, db, endedAfter, now, reader, target });
  const grant = found?.grants.find(({ schoolId }) => schoolId === found.school.id);
  return found && grant ? { ...found, grant } : null;
}

/** Keeps it for the office. */
export async function holdIfLate({
  capability,
  key,
  now,
  opened: { db, narrow },
  reader,
  sent,
  target,
}: {
  capability: ChangeCapability;
  key: string | undefined;
  now: Date;
  opened: OpenedSchools;
  reader: SchoolReader;
  sent: unknown;
  target: SchoolTarget;
}): Promise<Outcome> {
  const found = key ? await findLate({ capability, db, now, reader, target }) : null;

  if (!key || !found) {
    return NOT_FOUND;
  }

  await narrow(found.school);

  await holdForOffice({
    db,
    sent: {
      capability: capability.name,
      key,
      personId: found.grant.personId,
      sent,
      targetId: found.target.id,
    },
    target: found.target,
  });

  return { status: "held" };
}
