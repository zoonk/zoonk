import "server-only";
import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { forgetLines, toListed } from "../imports/forget-lines";
import { openContent, sealContent } from "../imports/import-content";
import { findSentAbout, forgetHeldStudents } from "../late/held-changes";
import { type NOT_RECORDS, type RecordTable } from "./record-tables";

export type Forgotten = {
  /** Adults the school knew only for these students. */
  adultIds: string[];
  /** Those of them with nothing left here about anybody else. */
  goneIds: string[];
  /** Whose records the school was asked to keep. What says something of them too stays. */
  heldIds: readonly string[];
  /** The students, by every record they have. */
  ids: string[];
  /** Adults who stay tied to them, since their words about somebody else go on a later night. */
  tiedIds: string[];
};

type Forget = (db: SchoolsDb, who: Forgotten) => Promise<{ rowCount: number | null }>;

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

/** A list still here names whoever it brought, and what the school already knew too. Nobody else's lines go. */
async function forgetInLists(
  db: SchoolsDb,
  { adultIds, heldIds, ids }: Forgotten,
): Promise<{ rowCount: number | null }> {
  const people = await db.query.schoolPeople.findMany({
    where: { id: { in: [...heldIds, ...ids] } },
  });

  const held = toListed(people.filter(({ id }) => heldIds.includes(id)));
  const { names } = toListed(people.filter(({ id }) => ids.includes(id)));
  const who = { ids: [...ids, ...adultIds], names };

  // Held, since somebody may be answering one or taking it back. One only started, or undone, has nothing in it.
  const { rows: lists } = await db.execute<{ content: string; id: string }>(sql`
    SELECT id, content FROM school_imports WHERE content <> '' ORDER BY id FOR UPDATE`);

  for (const { content, id } of lists) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db
      .update(tables.schoolImports)
      .set({ content: sealContent(forgetLines(openContent(content), { held, who })) })
      .where(eq(tables.schoolImports.id, id))
      .returning({ id: tables.schoolImports.id })
      .then(foundRow);
  }

  return { rowCount: lists.length };
}

/** What they sent themselves, and what of theirs came late and waits for the office. */
async function forgetReceipts(
  db: SchoolsDb,
  { adultIds, heldIds, ids }: Forgotten,
): Promise<{ rowCount: number }> {
  const places = await db.query.enrollments.findMany({ where: { personId: { in: ids } } });

  const waiting = await forgetHeldStudents(
    db,
    places.map(({ id }) => id),
  );

  const kept = await findSentAbout(db, heldIds);

  const own = await db
    .delete(tables.schoolReceipts)
    .where(
      matching.schoolReceipts({
        id: { notIn: kept.map(({ id }) => id) },
        personId: { in: [...ids, ...adultIds] },
      }),
    );

  return { rowCount: waiting.count + (own.rowCount ?? 0) };
}

/** A newcomer's own first test has their name in its title, and goes back to being called what the class's is. */
export function forgetFirstTests(
  db: SchoolsDb,
  { ids }: Pick<Forgotten, "ids">,
): Promise<{ rowCount: number | null }> {
  return db.execute<object>(sql`
    UPDATE assignments own SET title = (
      SELECT given.title FROM assignments given
      WHERE given.class_subject_id = own.class_subject_id AND given.kind = 'test'
        AND given.rules ->> 'isFirst' = 'true' AND given.enrollment_ids = '{}'
      ORDER BY given.created_at DESC LIMIT 1
    )
    WHERE own.kind = 'test' AND own.rules ->> 'isFirst' = 'true' AND own.enrollment_ids <> '{}'
      AND own.enrollment_ids <@ ARRAY(
        SELECT id FROM enrollments WHERE person_id = ANY(${sql.param([...ids])}::uuid[])
      )`);
}

/**
 * What happens in each table when a student is forgotten, in the order it's done. A test writes in every one of
 * them and looks for what's left.
 */
export const CHILD_RECORDS: Record<RecordTable | (typeof NOT_RECORDS)[number], Place> = {
  // Whether they came is attendance, which stays: a case with no story is read from its columns and never changes.
  absences: {
    forget: (db, { ids }) =>
      db
        .update(tables.absences)
        .set({ story: [] })
        .where(matching.absences({ personId: { in: ids } })),
  },
  assignments: { forget: forgetFirstTests },
  attendance_marks: "stays",
  attendance_rolls: "stays",
  class_sessions: "nobodys",
  class_subjects: "nobodys",
  concerns: {
    forget: (db, { ids }) =>
      db.delete(tables.concerns).where(matching.concerns({ personId: { in: ids } })),
    whenOld: true,
  },
  contacts: {
    forget: (db, { adultIds, ids }) =>
      db
        .delete(tables.contacts)
        .where(matching.contacts({ personId: { in: [...ids, ...adultIds] } })),
    whenOld: true,
  },
  curriculum_frameworks: "nobodys",
  curriculum_item_lessons: "nobodys",
  curriculum_item_skills: "nobodys",
  curriculum_items: "nobodys",
  enrollments: "stays",
  guardians: {
    forget: (db, { heldIds, ids, tiedIds }) =>
      db
        .delete(tables.guardians)
        .where(
          matching.guardians({
            adultId: { notIn: [...heldIds, ...tiedIds] },
            childId: { in: ids },
          }),
        ),
    whenOld: true,
  },
  mark_columns: "nobodys",
  marks: "stays",
  meeting_slots: {
    forget: (db, { ids }) =>
      db.delete(tables.meetingSlots).where(matching.meetingSlots({ childId: { in: ids } })),
  },
  message_deliveries: "messages",
  own_lessons: "nobodys",
  person_notes: {
    forget: (db, { ids }) =>
      db.delete(tables.personNotes).where(matching.personNotes({ personId: { in: ids } })),
    whenOld: true,
  },
  reading_texts: "nobodys",
  record_holds: {
    forget: (db, { goneIds, ids }) =>
      db
        .delete(tables.recordHolds)
        .where(matching.recordHolds({ personId: { in: [...ids, ...goneIds] } })),
    whenOld: true,
  },
  result_tallies: "nobodys",
  round_tests: "nobodys",
  school_classes: "nobodys",
  school_consents: {
    forget: (db, { ids }) =>
      db.delete(tables.schoolConsents).where(matching.schoolConsents({ personId: { in: ids } })),
  },
  school_history: "history",
  school_imports: { forget: forgetInLists },
  school_join_asks: "nobodys",
  school_messages: "messages",
  school_people: {
    forget: async (db, { goneIds, ids }) => {
      await db
        .update(tables.schoolPeople)
        .set({
          buddyKind: null,
          buddyName: null,
          homeAddress: null,
          photoUrl: null,
          wantsSigning: false,
        })
        .where(matching.schoolPeople({ id: { in: ids } }));

      return db.delete(tables.schoolPeople).where(matching.schoolPeople({ id: { in: goneIds } }));
    },
    whenOld: true,
  },
  school_receipts: { forget: forgetReceipts },
  school_roles: {
    forget: (db, { ids }) =>
      db.delete(tables.schoolRoles).where(matching.schoolRoles({ studentId: { in: ids } })),
  },
  school_years: "nobodys",
  student_courses: {
    forget: (db, { ids }) =>
      db.delete(tables.studentCourses).where(matching.studentCourses({ personId: { in: ids } })),
    whenOld: true,
  },
  student_emails: {
    forget: (db, { ids }) =>
      db.delete(tables.studentEmails).where(matching.studentEmails({ personId: { in: ids } })),
    whenOld: true,
  },
  student_words: {
    forget: (db, { ids }) =>
      db.delete(tables.studentWords).where(matching.studentWords({ personId: { in: ids } })),
    whenOld: true,
  },
  teaching_plans: "nobodys",
  term_results: {
    // What was never sent isn't their report.
    forget: (db, { ids }) =>
      db
        .update(tables.termResults)
        .set({ commentDraft: null })
        .where(matching.termResults({ enrollment: { personId: { in: ids } } })),
  },
  test_rounds: "nobodys",
  training_lessons: "nobodys",
  work_answers: "work",
  works: "work",
  writing_tasks: "nobodys",
};
