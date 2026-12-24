import { type SchoolsDb } from "../access/in-schools";
import { liveRole } from "../roles/role-rules";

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
    await db.schoolRole.findMany({ where: { ...liveRole(now), personId: from } }),
    await db.schoolRole.findMany({ where: { endsAt: null, personId: to } }),
    await db.guardian.findMany({ where: { adultId: from } }),
    await db.guardian.findMany({ where: { adultId: to } }),
    await db.contact.findMany({ where: { personId: from } }),
    await db.contact.findMany({ where: { personId: to } }),
  ];

  const newRoles = roles.filter(
    (role) =>
      !ownRoles.some(
        (own) =>
          own.role === role.role &&
          own.reach === role.reach &&
          own.classId === role.classId &&
          own.classSubjectId === role.classSubjectId &&
          own.studentId === role.studentId,
      ),
  );

  const newChildren = children.filter(
    ({ childId }) => childId !== to && !ownChildren.some((own) => own.childId === childId),
  );

  const newContacts = contacts.filter(
    ({ address, channel }) =>
      !ownContacts.some((own) => own.address === address && own.channel === channel),
  );

  await db.schoolRole.updateMany({
    data: { personId: to },
    where: { id: { in: newRoles.map(({ id }) => id) } },
  });

  await db.guardian.updateMany({
    data: { adultId: to },
    where: { id: { in: newChildren.map(({ id }) => id) } },
  });

  await db.contact.updateMany({
    data: { personId: to },
    where: { id: { in: newContacts.map(({ id }) => id) } },
  });

  // The messages they already got open for who they are now.
  await db.messageDelivery.updateMany({
    data: { personId: to },
    where: { message: { deliveries: { none: { personId: to } } }, personId: from },
  });

  await db.schoolMessage.updateMany({ data: { senderId: to }, where: { senderId: from } });
  await db.schoolPerson.update({ data: { mergedIntoId: to }, where: { id: from } });
  return newChildren;
}
