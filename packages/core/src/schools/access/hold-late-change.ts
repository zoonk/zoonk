import "server-only";
import { type ChangeCapability } from "./define-school-capability";
import { findAllowed, toAsked } from "./find-allowed";
import { type OpenedSchools } from "./in-schools";
import { type SchoolReader } from "./reader";
import { holdForOffice } from "./receipts";
import { NOT_FOUND, type Outcome } from "./school-answer";
import { type SchoolTarget } from "./targets";

/** How long a phone keeps what it couldn't send: two days. */
const QUEUE_MS = 172_800_000;
/** More than the paper tests of every class one teacher has. */
const MOST_HELD = 500;

/** What a role that has just ended would have let through, kept for the office. */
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
  if (!key || !capability.fromQueue) {
    return NOT_FOUND;
  }

  const endedAfter = new Date(now.getTime() - QUEUE_MS);
  const asked = toAsked(capability);
  const found = await findAllowed({ asked, db, endedAfter, now, reader, target });
  const grant = found?.grants.find(({ schoolId }) => schoolId === found.school.id);

  if (!found || !grant) {
    return NOT_FOUND;
  }

  await narrow(found.school);

  const held = await db.schoolReceipt.count({
    where: { outcome: "held", personId: grant.personId },
  });

  if (held >= MOST_HELD) {
    return NOT_FOUND;
  }

  await holdForOffice({
    db,
    sent: {
      capability: capability.name,
      key,
      personId: grant.personId,
      sent,
      targetId: found.target.id,
    },
    target: found.target,
  });

  return { status: "held" };
}
