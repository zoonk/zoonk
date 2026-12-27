import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { isUuid } from "@zoonk/utils/uuid";
import { followRoundsAgain } from "../rounds/follow-round";
import { type Filled } from "./import-content";
import { saveClasses, saveEnrollments } from "./save-classes";
import { dropChildrensOwn, saveEmails } from "./save-emails";
import {
  fillKnown,
  findAdults,
  makeNumberBook,
  saveContacts,
  saveGuardians,
  savePeople,
} from "./save-people";
import { saveRoles } from "./save-staff";
import { type MadeRows, type Saving } from "./saving";

/** Where a student lives is the family's contact, for whoever may change those. */
function keepAllowed({ can, list, ...saving }: Saving): Saving {
  const students = list.students.map((student) => ({ ...student, homeAddress: null }));
  return { ...saving, can, list: can.contacts ? list : { ...list, students } };
}

/** Everything a list says, in the transaction that saves it. */
export async function saveList(asked: Saving): Promise<{ filled: Filled[]; made: MadeRows }> {
  const saving = keepAllowed(asked);
  const { can, db, keepsRecords, list } = saving;
  const adults = keepsRecords && can.custody ? list.adults : [];
  const listed = list.students.map(({ id }) => id);

  const known = await db.query.schoolPeople.findMany({
    columns: { id: true },
    where: {
      id: { in: [...listed, ...list.staff.map(({ id }) => id)].filter((id) => isUuid(id)) },
    },
  });

  const isKnown = new Set(known.map(({ id }) => id));
  const newStaff = list.staff.filter(({ id }) => !isKnown.has(id));
  const adultIds = await findAdults({ adults, db, staff: newStaff, students: list.students });

  const ids = new Map([
    ...listed.filter((id) => !isKnown.has(id)).map((id) => [id, randomUUIDv7()] as const),
    ...adultIds,
  ]);

  const existing = await db.query.schoolPeople.findMany({
    columns: { id: true },
    where: { id: { in: [...adultIds.values()] } },
  });

  const there = new Set(existing.map(({ id }) => id));

  const classes = await saveClasses(saving);

  const toOwnNumber = await makeNumberBook(db);

  const filled = await fillKnown({
    db,
    keepsRecords,
    known: list.students.filter(({ id }) => isKnown.has(id)),
    toOwnNumber,
  });

  const people = await savePeople({
    adults: adults.filter(({ id }) => !there.has(ids.get(id) ?? "")),
    ids,
    saving: {
      ...saving,
      list: { ...list, staff: newStaff.filter(({ id }) => !there.has(ids.get(id) ?? "")) },
    },
    toOwnNumber,
  });

  // A practice space writes a phone only for someone who works here, so the job comes first.
  const { roles, subjects } = await saveRoles({ classes, ids, saving });
  const saved = can.contacts ? await saveContacts({ adults, ids, saving }) : [];
  const guardians = can.custody ? await saveGuardians({ ids, saving }) : [];
  // Once the list's own families are there, so neither gets what the other logs in with.
  const contacts = await dropChildrensOwn(db, saved);
  const studentEmails = can.contacts ? await saveEmails({ ids, saving }) : [];
  const enrollments = await saveEnrollments({ classes, ids, saving });
  await followRoundsAgain(saving.db, new Date());

  return {
    filled,
    made: {
      classes: classes.made.map(({ id }) => id),
      contacts,
      enrollments,
      guardians,
      people,
      roles,
      studentEmails,
      subjects: [...classes.subjects, ...subjects],
    },
  };
}
