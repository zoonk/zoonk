import { type BlueprintExtraction, type ReadingCorrection } from "./extract-exam-blueprint";

/** What a subject's own read copies from its syllabus (`readSubjectTopics`). */
export type SubjectTopics = {
  /** When the topics are a skills matrix's paired contents (ENEM's); empty otherwise. */
  matrix: string[];
  /** Each with the first of `topics` under it; empty when the syllabus has no headings. */
  topicHeadings: { firstTopic: string; name: string }[];
  topics: string[];
};

type ReadSubject = BlueprintExtraction["subjects"][number];

/** `passages`, where the reading found it, tell apart subjects that share a name across roles. */
export type TopicSubject = Pick<ReadSubject, "choiceGroup" | "group" | "name"> &
  Partial<Pick<ReadSubject, "onlyFor" | "passages">>;

/** A subject's topics are read on their own, so only their read is told about them. */
export function isTopicsCorrection(
  correction: ReadingCorrection,
): correction is Extract<ReadingCorrection, { kind: "unconfirmed" }> {
  return correction.kind === "unconfirmed" && correction.part === "topics";
}

export function listTopicSubjects(extraction: BlueprintExtraction): TopicSubject[] {
  return extraction.subjects.map(({ choiceGroup, group, name, onlyFor, passages }) => ({
    choiceGroup,
    group,
    name,
    onlyFor,
    passages,
  }));
}

/** The reading lists subjects alone; each one's topics come from its own read. */
export function withEmptyTopics<
  TSubject extends Omit<BlueprintExtraction["subjects"][number], keyof SubjectTopics>,
>(reading: Omit<BlueprintExtraction, "subjects"> & { subjects: TSubject[] }): BlueprintExtraction {
  return {
    ...reading,
    subjects: reading.subjects.map((subject) => ({
      ...subject,
      matrix: [],
      topicHeadings: [],
      topics: [],
    })),
  };
}

/**
 * `found` holds each subject's read by its index. A read that keeps failing fails the reading
 * instead, since a subject saved without its syllabus would replace the one learners have.
 */
export function applySubjectTopics({
  extraction,
  found,
}: {
  extraction: BlueprintExtraction;
  found: readonly SubjectTopics[];
}): BlueprintExtraction {
  return {
    ...extraction,
    subjects: extraction.subjects.map((subject, index) => ({ ...subject, ...found[index] })),
  };
}
