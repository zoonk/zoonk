import { ITEM_NUMBER } from "@zoonk/utils/string";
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

const CLAUSE_END = /[:.]\s/gu;

/**
 * Where a scattered formula starts: a symbol font's "=", which a PDF's text puts in the private
 * use area, an "=" with nothing after it ("0 E = ,"), or the single digits its fractions leave in
 * a row ("1 2 1 2"). An "=" with its other side isn't one: a syllabus written as text keeps its
 * formulas whole ("equazioni del tipo f(x) = a").
 */
const FORMULA_START =
  /\uF03D|=(?=\s*(?:[,;:]|$))|(?<![\p{L}\p{N}.])\d(?:[\s,]+\d(?![\p{L}\p{N}.])){2}/u;

const PRIVATE_GLYPH = /[\uE000-\uF8FF]/gu;

/**
 * A PDF's text scatters a formula into letters and a symbol font's private glyphs no learner can
 * read, so a topic that still gives one ends at the clause the formula starts, and loses the
 * glyphs. The documents' words stay in order, so the topic is still found in them word for word.
 */
function toReadableTopic(topic: string): string {
  const sign = topic.search(FORMULA_START);
  const start = ITEM_NUMBER.exec(topic)?.[0].length ?? 0;

  const cut =
    sign === -1
      ? undefined
      : [...topic.slice(0, sign).matchAll(CLAUSE_END)]
          .map((end) => end.index)
          .findLast((index) => index > start);

  return topic
    .slice(0, cut)
    .replaceAll(PRIVATE_GLYPH, "")
    .replaceAll(/\s+/gu, " ")
    .replace(/[\s,;:]+$/u, "")
    .trim();
}

export function toReadableTopics(read: SubjectTopics): SubjectTopics {
  return {
    ...read,
    topicHeadings: read.topicHeadings.map((heading) => ({
      ...heading,
      firstTopic: toReadableTopic(heading.firstTopic),
    })),
    topics: read.topics.map((topic) => toReadableTopic(topic)),
  };
}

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
