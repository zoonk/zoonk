import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { ITEM_NUMBER } from "@zoonk/utils/string";
import { type ExtractionDocument, findStatedTopics } from "./blueprint-passages";

type BlueprintSubject = BlueprintExtraction["subjects"][number];

const SENTENCE_END = /\.\s+/gu;

/**
 * "3.6.10 A. B. C" as "3.6.10 A. B", then "3.6.10 A": its leading sentences, longest first. The
 * item number's own period ("1. Photosynthesis") ends no sentence.
 */
function toLeadingSentences(topic: string): string[] {
  const start = ITEM_NUMBER.exec(topic)?.[0].length ?? 0;

  return [...topic.matchAll(SENTENCE_END)]
    .filter((end) => end.index > start)
    .map((end) => topic.slice(0, end.index))
    .toReversed();
}

/**
 * A PDF can break an item that runs on with several sentences across a page's footer, so the whole
 * item is in no document's text and the topic would be dropped. It keeps instead its longest leading
 * sentences a document states ("3.6.10 Интерференция света. Когерентные источники").
 */
export function keepStatedSentences<Subject extends BlueprintSubject>({
  documents,
  subject,
}: {
  documents: ExtractionDocument[];
  subject: Subject;
}): Subject {
  const stated = new Set(findStatedTopics({ documents, subject }));
  const missing = subject.topics.filter((topic) => !stated.has(topic));
  const candidates = missing.flatMap((topic) => toLeadingSentences(topic));

  if (candidates.length === 0) {
    return subject;
  }

  const found = new Set(
    findStatedTopics({ documents, subject: { ...subject, topics: candidates } }),
  );

  const kept = new Map(
    missing.flatMap((topic) => {
      const sentences = toLeadingSentences(topic).find((sentence) => found.has(sentence));
      return sentences ? [[topic, sentences] as const] : [];
    }),
  );

  if (kept.size === 0) {
    return subject;
  }

  return {
    ...subject,
    topicHeadings: subject.topicHeadings.map((heading) => ({
      ...heading,
      firstTopic: kept.get(heading.firstTopic) ?? heading.firstTopic,
    })),
    topics: subject.topics.map((topic) => kept.get(topic) ?? topic),
  };
}
