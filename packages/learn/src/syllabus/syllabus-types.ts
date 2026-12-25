import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";

export type SyllabusSubject = SyllabusView["subjects"][number];
export type SyllabusTopic = SyllabusSubject["topics"][number];
export type SyllabusChapter = SyllabusSubject["chapters"][number];
export type NotPlannedReason = NonNullable<SyllabusTopic["notPlannedReason"]>;
