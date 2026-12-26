import "server-only";
import { matching, tables } from "@zoonk/db";
import { z } from "zod";
import { type ChangeCapability } from "./define-school-capability";
import { findAllowed, toAsked } from "./find-allowed";
import { type OpenedSchools, type SchoolsDb } from "./in-schools";
import { type SchoolReader } from "./reader";
import { holdForOffice } from "./receipts";
import { NOT_FOUND, type Outcome } from "./school-answer";
import { type SchoolTarget } from "./targets";

/** How long a phone keeps what it couldn't send: two days. */
const QUEUE_MS = 172_800_000;
/** More than the paper tests of every class one teacher has. */
const MOST_HELD = 500;

/** Who did it, as their phone was told. */
const saidBySchema = z.object({ by: z.string() });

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

  const { data: said } = saidBySchema.safeParse(sent);

  // Another person signed in on the phone that has it.
  if (said && said.by !== found.grant.personId) {
    return { reason: "otherPerson", status: "refused" };
  }

  await narrow(found.school);

  const held = await db.$count(
    tables.schoolReceipts,
    matching.schoolReceipts({ outcome: "held", personId: found.grant.personId }),
  );

  if (held >= MOST_HELD) {
    return NOT_FOUND;
  }

  return holdForOffice({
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
}
