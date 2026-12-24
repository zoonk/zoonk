import { type SchoolArea } from "../access/areas";

type RecordTable = {
  /** What someone must be allowed to see to take it. Null when each row says it in its `area`. */
  area: SchoolArea | null;
  /** The column that says which child a row is about, for a family that asks for theirs. */
  child?: "about_id" | "enrollment_id" | "person_id";
};

/** Every table a school's records are in, in the order the guide lists them. A test holds it to the schema. */
export const RECORD_TABLES = {
  // oxlint-disable sort-keys -- People first, then their classes, marks, days and words.
  school_people: { area: "people" },
  contacts: { area: "contacts", child: "person_id" },
  guardians: { area: "custody" },
  school_roles: { area: "roles" },
  school_consents: { area: "contacts", child: "person_id" },
  school_years: { area: "settings" },
  school_classes: { area: "classes" },
  class_subjects: { area: "classes" },
  enrollments: { area: "people", child: "person_id" },
  mark_columns: { area: "marks" },
  marks: { area: "marks", child: "enrollment_id" },
  term_results: { area: "results", child: "enrollment_id" },
  attendance_rolls: { area: "attendance" },
  attendance_marks: { area: "attendance", child: "enrollment_id" },
  absences: { area: "attendance", child: "person_id" },
  assignments: { area: "work" },
  works: { area: "work", child: "person_id" },
  work_answers: { area: "work", child: "person_id" },
  masteries: { area: "learning", child: "person_id" },
  class_sessions: { area: "teaching" },
  teaching_plans: { area: "teaching" },
  curriculum_frameworks: { area: "teaching" },
  curriculum_items: { area: "teaching" },
  curriculum_item_lessons: { area: "teaching" },
  curriculum_item_skills: { area: "teaching" },
  person_notes: { area: null, child: "person_id" },
  concerns: { area: "care" },
  school_messages: { area: "messages", child: "about_id" },
  message_deliveries: { area: "messages" },
  meeting_slots: { area: "messages" },
  school_history: { area: null },
  // oxlint-enable sort-keys
} as const satisfies Record<string, RecordTable>;

export type RecordTableName = keyof typeof RECORD_TABLES;

const tables: Record<RecordTableName, RecordTable> = RECORD_TABLES;

export function getRecordTable(name: RecordTableName): RecordTable {
  return tables[name];
}

/** Not a record: a list on its way in, gone in days, and what a device sent twice. */
export const NOT_RECORDS = ["school_imports", "school_receipts"] as const;

export const RECORD_TABLE_NAMES = Object.keys(RECORD_TABLES).filter(
  (name): name is RecordTableName => name in RECORD_TABLES,
);
