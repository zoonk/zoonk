import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { isUuid } from "@zoonk/utils/uuid";
import { refuse } from "../access/define-school-capability";
import { nameSubjects } from "../classes/own-subjects";
import { holdPeople } from "../people/enroll";
import { isForGrownUps } from "../places/grown-ups";
import { followRoundsAgain } from "../rounds/follow-round";
import { type Filled } from "./import-content";
import { saveClasses, saveEnrollments } from "./save-classes";
import { saveEmails, settleSharedEmails } from "./save-emails";
import {
  fillKnown,
  findAdults,
  makeNumberBook,
  saveContacts,
  saveGuardians,
  savePeople,
} from "./save-people";
import { saveRoles } from "./save-staff";
import { type Ids, type MadeRows, type Saving } from "./saving";

/** Where a student lives is the family's contact, for whoever may change those. */
function keepAllowed({ can, list, ...saving }: Saving): Saving {
  const students = list.students.map((student) => ({ ...student, homeAddress: null }));
  return { ...saving, can, list: can.contacts ? list : { ...list, students } };
}

/** The lines of everybody it names, by who they are at the school, so they're found again whatever they're called then. */
function findLines({
  ids,
  people,
}: {
  ids: Ids;
  people: readonly { id: string; rows: string[] }[];
}) {
  const byPerson = Map.groupBy(people, ({ id }) => ids.get(id) ?? id);

  return Object.fromEntries(
    [...byPerson].map(([personId, own]) => [
      personId,
      [...new Set(own.flatMap(({ rows }) => rows))],
    ]),
  );
}

type SavedList = { filled: Filled[]; lines: Record<string, string[]>; made: MadeRows };

/** Everything a list says, in the transaction that saves it. */
export async function saveList(asked: Saving): Promise<SavedList> {
  const saving = keepAllowed(asked);
  const { can, db, keepsRecords, list, place, schoolId, year } = saving;
  const adults = keepsRecords && can.custody ? list.adults : [];
  const listed = list.students.map(({ id }) => id);
  const hereIds = [...listed, ...list.staff.map(({ id }) => id)].filter((id) => isUuid(id));
  await holdPeople(db, hereIds);

  const known = await db.query.schoolPeople.findMany({
    columns: { id: true, mergedIntoId: true },
    where: { id: { in: hereIds } },
  });

  // Two records were joined since the list was read. Read again, it finds the one they're kept under.
  if (known.some(({ mergedIntoId }) => mergedIntoId)) {
    return refuse("joinedSince");
  }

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

  // A university's staff list is what says its subjects.
  const { subjects: named } = isForGrownUps(place)
    ? await nameSubjects(db, {
        names: list.staff.flatMap(({ teaches }) => teaches.flatMap(({ subjects }) => subjects)),
        schoolId,
        yearId: year.id,
      })
    : place;

  // A practice space writes a phone only for someone who works here, so the job comes first.
  const { roles, subjects } = await saveRoles({
    classes,
    ids,
    saving: { ...saving, place: { ...place, subjects: named } },
  });

  const saved = can.contacts ? await saveContacts({ adults, ids, saving }) : [];
  const guardians = can.custody ? await saveGuardians({ ids, saving }) : [];
  const enrollments = await saveEnrollments({ classes, ids, saving });

  // With a teacher alone, the class they're in says whether they may have one.
  const studentEmails = can.contacts ? await saveEmails({ ids, saving }) : [];

  const contacts = await settleSharedEmails(db, {
    childIds: listed.map((id) => ids.get(id) ?? id),
    contactIds: saved,
    emailIds: studentEmails,
  });

  await followRoundsAgain(saving.db, new Date());

  return {
    filled,
    lines: findLines({ ids, people: [...list.students, ...list.staff, ...adults] }),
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
