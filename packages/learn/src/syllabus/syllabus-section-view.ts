import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { type SyllabusSubject } from "./syllabus-types";

export type SyllabusSectionSubject = Omit<SyllabusSubject, "chapters" | "topics"> & {
  topicCount: number;
};

export type SyllabusSectionView = Omit<SyllabusView, "subjects"> & {
  subjects: SyllabusSectionSubject[];
};

export function toSyllabusSection(syllabus: SyllabusView): SyllabusSectionView {
  return {
    ...syllabus,
    subjects: syllabus.subjects.map(({ chapters: _chapters, topics, ...subject }) => ({
      ...subject,
      topicCount: topics.length,
    })),
  };
}
