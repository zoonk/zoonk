import { type SchoolRole, eq, foundRow, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { dropSharedEmails } from "../people/student-emails";
import { liveRole } from "../roles/role-rules";

function isSameRole(own: SchoolRole, role: SchoolRole): boolean {
  return (
    own.role === role.role &&
    own.reach === role.reach &&
    own.classId === role.classId &&
    own.classSubjectId === role.classSubjectId &&
    own.studentId === role.studentId
  );
}

/** A role with a last day never stands in for the same one without it. */
function lastsAsLong(own: Pick<SchoolRole, "endsAt">, other: Pick<SchoolRole, "endsAt">): boolean {
  return own.endsAt === null || (other.endsAt !== null && own.endsAt >= other.endsAt);
}

/**
 * Someone who's already in the school under another record, such as a teacher whose child studies there. All
 * that the invited record was for goes to the one they sign in with, so they're one person here. Says which
 * children came along.
 */
export async function joinRecords({
  db,
  from,
  now,
  to,
}: {
  db: SchoolsDb;
  from: string;
  now: Date;
  to: string;
}) {
  const [roles, ownRoles, children, ownChildren, contacts, ownContacts] = [
    await db.query.schoolRoles.findMany({ where: { ...liveRole(now), personId: from } }),
    await db.query.schoolRoles.findMany({ where: { ...liveRole(now), personId: to } }),
    await db.query.guardians.findMany({ where: { adultId: from } }),
    await db.query.guardians.findMany({ where: { adultId: to } }),
    await db.query.contacts.findMany({ where: { personId: from } }),
    await db.query.contacts.findMany({ where: { personId: to } }),
  ];

  const newRoles = roles.filter(
    (role) => !ownRoles.some((own) => isSameRole(own, role) && lastsAsLong(own, role)),
  );

  // The one that lasts longer takes its place, so ending it later leaves nothing open.
  const replaced = ownRoles.filter((own) => newRoles.some((role) => isSameRole(own, role)));

  await db
    .update(tables.schoolRoles)
    .set({ endsAt: now })
    .where(matching.schoolRoles({ id: { in: replaced.map(({ id }) => id) } }));

  const newChildren = children.filter(
    ({ childId }) => childId !== to && !ownChildren.some((own) => own.childId === childId),
  );

  const newContacts = contacts.filter(
    ({ address, channel }) =>
      !ownContacts.some((own) => own.address === address && own.channel === channel),
  );

  await db
    .update(tables.schoolRoles)
    .set({ personId: to })
    .where(matching.schoolRoles({ id: { in: newRoles.map(({ id }) => id) } }));

  await db
    .update(tables.guardians)
    .set({ adultId: to })
    .where(matching.guardians({ id: { in: newChildren.map(({ id }) => id) } }));

  await db
    .update(tables.contacts)
    .set({ personId: to })
    .where(matching.contacts({ id: { in: newContacts.map(({ id }) => id) } }));

  // The messages they already got open for who they are now.
  await db
    .update(tables.messageDeliveries)
    .set({ personId: to })
    .where(
      matching.messageDeliveries({
        message: { NOT: { deliveries: { personId: to } } },
        personId: from,
      }),
    );

  await db
    .update(tables.schoolMessages)
    .set({ senderId: to })
    .where(eq(tables.schoolMessages.senderId, from));

  foundRow(
    await db
      .update(tables.schoolPeople)
      .set({ mergedIntoId: to })
      .where(eq(tables.schoolPeople.id, from))
      .returning({ id: tables.schoolPeople.id }),
  );

  const own = await db.query.guardians.findMany({
    columns: { childId: true },
    where: { adultId: to },
  });

  for (const { childId } of own) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await dropSharedEmails(db, childId);
  }

  return newChildren;
}
