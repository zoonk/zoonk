import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { openContent } from "../imports/import-content";
import { toSchoolSearch } from "../official-schools/official-school";
import { type NOT_RECORDS, type RecordTable } from "./record-tables";

export type Forgotten = {
  /** Adults the school knew only for these students. */
  adultIds: string[];
  /** Those of them with nothing left here about anybody else. */
  goneIds: string[];
  /** The students, by every record they have. */
  ids: string[];
  /** Adults who stay tied to them: one that's held, or whose words about somebody else go on a later night. */
  tiedIds: string[];
};

type Forget = (db: SchoolsDb, who: Forgotten) => Promise<{ count: number }>;

type Place =
  /** Deleted in batches with its files, by the name that starts with `forget`. */
  | "history"
  | "messages"
  | "work"
  /** Nothing in it is about one student. */
  | "nobodys"
  /** What a school has to prove: who they were, their classes, their grades and their attendance. */
  | "stays"
  | {
      forget: Forget;
      /** Also once they left so long ago that the place's time for notes is over, though no family asked. */
      whenOld?: true;
    };

/** A list still here names whoever it brought, and what the school already knew too. */
async function forgetLists(db: SchoolsDb, { ids }: Forgotten): Promise<{ count: number }> {
  const people = await db.schoolPerson.findMany({ where: { id: { in: ids } } });

  const names = people.map((one) =>
    [one.givenName, one.familyName].map((name) => toSchoolSearch(name)),
  );

  const lists = await db.schoolImport.findMany({ select: { content: true, id: true } });

  const theirs = lists.filter(({ content }) => {
    const rows = openContent(content).sheets.flatMap((sheet) => sheet.rows);
    const searched = rows.map((row) => toSchoolSearch(row.join(" ")));
    return searched.some((row) => names.some((name) => name.every((part) => row.includes(part))));
  });

  return db.schoolImport.deleteMany({ where: { id: { in: theirs.map(({ id }) => id) } } });
}

/** What they sent themselves, and an answer sheet of theirs that came late and waits for the office. */
async function forgetReceipts(
  db: SchoolsDb,
  { adultIds, ids }: Forgotten,
): Promise<{ count: number }> {
  const places = await db.enrollment.findMany({ where: { personId: { in: ids } } });
  const held = await db.schoolReceipt.findMany({ where: { asked: { not: null } } });

  const theirs = held.filter(({ asked }) => {
    const sent = unseal(asked ?? "");
    return places.some(({ id }) => sent.includes(`"enrollmentId":"${id}"`));
  });

  return db.schoolReceipt.deleteMany({
    where: {
      OR: [
        { personId: { in: [...ids, ...adultIds] } },
        { capability: "saveSheet", id: { in: theirs.map(({ id }) => id) } },
      ],
    },
  });
}

/**
 * What happens in each table when a student is forgotten, in the order it's done. A test writes in every one of
 * them and looks for what's left.
 */
export const CHILD_RECORDS: Record<RecordTable | (typeof NOT_RECORDS)[number], Place> = {
  // Whether they came is attendance, which stays: a case with no story is read from its columns and never changes.
  absences: {
    forget: (db, { ids }) =>
      db.absence.updateMany({ data: { story: [] }, where: { personId: { in: ids } } }),
  },
  assignments: "nobodys",
  attendance_marks: "stays",
  attendance_rolls: "stays",
  class_sessions: "nobodys",
  class_subjects: "nobodys",
  concerns: {
    forget: (db, { ids }) => db.concern.deleteMany({ where: { personId: { in: ids } } }),
    whenOld: true,
  },
  contacts: {
    forget: (db, { adultIds, ids }) =>
      db.contact.deleteMany({ where: { personId: { in: [...ids, ...adultIds] } } }),
    whenOld: true,
  },
  curriculum_frameworks: "nobodys",
  curriculum_item_lessons: "nobodys",
  curriculum_item_skills: "nobodys",
  curriculum_items: "nobodys",
  enrollments: "stays",
  guardians: {
    forget: (db, { ids, tiedIds }) =>
      db.guardian.deleteMany({ where: { adultId: { notIn: tiedIds }, childId: { in: ids } } }),
    whenOld: true,
  },
  mark_columns: "nobodys",
  marks: "stays",
  masteries: {
    forget: (db, { ids }) => db.mastery.deleteMany({ where: { personId: { in: ids } } }),
    whenOld: true,
  },
  meeting_slots: {
    forget: (db, { ids }) => db.meetingSlot.deleteMany({ where: { childId: { in: ids } } }),
  },
  message_deliveries: "messages",
  own_lessons: "nobodys",
  person_notes: {
    forget: (db, { ids }) => db.personNote.deleteMany({ where: { personId: { in: ids } } }),
    whenOld: true,
  },
  reading_texts: "nobodys",
  record_holds: {
    forget: (db, { goneIds, ids }) =>
      db.recordHold.deleteMany({ where: { personId: { in: [...ids, ...goneIds] } } }),
    whenOld: true,
  },
  school_classes: "nobodys",
  school_consents: {
    forget: (db, { ids }) => db.schoolConsent.deleteMany({ where: { personId: { in: ids } } }),
  },
  school_history: "history",
  school_imports: { forget: forgetLists },
  school_join_asks: "nobodys",
  school_messages: "messages",
  school_people: {
    forget: async (db, { goneIds, ids }) => {
      await db.schoolPerson.updateMany({ data: { photoUrl: null }, where: { id: { in: ids } } });
      return db.schoolPerson.deleteMany({ where: { id: { in: goneIds } } });
    },
    whenOld: true,
  },
  school_receipts: { forget: forgetReceipts },
  school_roles: {
    forget: (db, { ids }) => db.schoolRole.deleteMany({ where: { studentId: { in: ids } } }),
  },
  school_years: "nobodys",
  teaching_plans: "nobodys",
  term_results: {
    // What was never sent isn't their report.
    forget: (db, { ids }) =>
      db.termResult.updateMany({
        data: { commentDraft: null },
        where: { enrollment: { personId: { in: ids } } },
      }),
  },
  work_answers: "work",
  works: "work",
};
