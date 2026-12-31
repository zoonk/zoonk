/** Every table a school's records are in, in the order the guide lists them. A test holds it to the schema. */
export const RECORD_TABLES = [
  "school_people",
  "contacts",
  "student_emails",
  "student_words",
  "student_courses",
  "school_roles",
  "school_consents",
  "record_holds",
  "school_join_asks",
  "school_years",
  "school_classes",
  "class_subjects",
  "enrollments",
  "mark_columns",
  "marks",
  "term_results",
  "attendance_rolls",
  "attendance_marks",
  "absences",
  "test_rounds",
  "round_tests",
  "assignments",
  "reading_texts",
  "works",
  "work_answers",
  "masteries",
  "class_sessions",
  "own_lessons",
  "training_lessons",
  "teaching_plans",
  "writing_tasks",
  "curriculum_frameworks",
  "curriculum_items",
  "curriculum_item_lessons",
  "curriculum_item_skills",
  "meeting_slots",
  "school_history",
  "guardians",
  "person_notes",
  "concerns",
  "school_messages",
  "message_deliveries",
] as const;

export type RecordTable = (typeof RECORD_TABLES)[number];

/**
 * What few people at the school may open, or only the two who wrote it. The school answers for these too, so
 * they're in its download, and the guide says what they are.
 */
export const PRIVATE_TABLES = [
  "guardians",
  "person_notes",
  "concerns",
  "school_messages",
  "message_deliveries",
] as const satisfies readonly RecordTable[];

/** Not a record: a list on its way in, gone in days, what a device sent twice, and counts of what's here already. */
export const NOT_RECORDS = ["result_tallies", "school_imports", "school_receipts"] as const;
