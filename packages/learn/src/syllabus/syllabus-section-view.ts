import {
  type SyllabusSubject,
  type SyllabusTopic,
  type SyllabusView,
} from "@zoonk/core/view-models/syllabus/syllabus-contract";

export type SyllabusSectionSubject = Omit<SyllabusSubject, "chapters" | "topics"> & {
  topics: Omit<SyllabusTopic, "chapters">[];
};

export type SyllabusSectionView = Omit<SyllabusView, "subjects"> & {
  subjects: SyllabusSectionSubject[];
};

/**
 * Drops the chapters, which for a big exam (ENEM's run to ~60 KB) would ride in the page and every
 * prefetch of it.
 */
export function toSyllabusSection(syllabus: SyllabusView): SyllabusSectionView {
  return {
    ...syllabus,
    subjects: syllabus.subjects.map(({ chapters: _chapters, topics, ...subject }) => ({
      ...subject,
      topics: topics.map(({ chapters: _topicChapters, ...topic }) => topic),
    })),
  };
}

/**
 * For a screen that lists a subject's chapters under its topics: drops the subject's own list, which
 * for a big exam is half the payload. A subject without topics keeps it.
 */
export function toSyllabusOutline(syllabus: SyllabusView): SyllabusView {
  return {
    ...syllabus,
    subjects: syllabus.subjects.map((subject) =>
      subject.topics.length > 0 ? { ...subject, chapters: [] } : subject,
    ),
  };
}
