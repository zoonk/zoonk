import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { ITEM_NUMBER } from "@zoonk/utils/string";
import { type ExamStructure } from "./blueprint-contract";
import { type ExtractionDocument, findStatedTopics } from "./blueprint-passages";
import { keepStatedSentences } from "./stated-sentences";
import { type TopicGroup, groupTopicsByHeading } from "./topic-groups";

type ExtractionSubject = BlueprintExtraction["subjects"][number];

/** "Lei X. Disponível em: <https://…>", or an address with a few words of its own before it. */
const LINK_NOTE =
  /[\s,.;(–-]*(?:\p{L}+\s+(?:em|en|at|on|sur|unter|su)\s*:?\s*)?<?(?:https?:\/\/|www\.)\S+.*$/su;

/** "a) Ethics": a letter counts items without saying which one sits inside which, as a number does. */
const ITEM_LETTER = /^\p{L}\)\s+/u;

/** The list goes on in the next item: "Lei X (artigos 3º ao 19) e", never "o número e". */
const NEXT_ITEM = /(?<=[\d)\],;])\s+(?:e|and|y|et|und)$/u;

/** A topic as a learner reads it, once the documents were found to state it word for word. */
function toTopic(topic: string): string {
  return topic
    .trim()
    .replace(ITEM_LETTER, "")
    .replace(LINK_NOTE, "")
    .replace(NEXT_ITEM, "")
    .replace(/[.;,:]+$/u, "");
}

function withoutAddedNumbers({
  documents,
  subject,
}: {
  documents: ExtractionDocument[];
  subject: ExtractionSubject;
}): ExtractionSubject {
  const stated = new Set(findStatedTopics({ documents, subject }));

  const topics = subject.topics.map((topic) =>
    stated.has(topic) ? topic : topic.trim().replace(ITEM_NUMBER, ""),
  );

  return { ...subject, topics };
}

function toMatrix({
  documents,
  subject,
}: {
  documents: ExtractionDocument[];
  subject: ExtractionSubject;
}): { matrix?: string[] } {
  const matrix = subject.matrix ?? [];
  const stated = findStatedTopics({ documents, subject: { ...subject, topics: matrix } });
  return stated.length > 0 ? { matrix: [...new Set(stated.map((line) => toTopic(line)))] } : {};
}

function toTopicGroups({
  documents,
  stated,
  subject,
}: {
  documents: ExtractionDocument[];
  stated: ReadonlySet<string>;
  subject: ExtractionSubject;
}): { topicGroups?: TopicGroup[] } {
  const headings = subject.topicHeadings ?? [];

  const named = new Set(
    findStatedTopics({
      documents,
      subject: { ...subject, topics: headings.map((heading) => heading.name) },
    }),
  );

  const groups = groupTopicsByHeading({
    headings: headings
      .filter((heading) => named.has(heading.name))
      .map((heading) => ({ ...heading, firstTopic: toTopic(heading.firstTopic) })),
    topics: subject.topics.map((topic) => ({ kept: stated.has(topic), text: toTopic(topic) })),
  });

  return groups.length > 0 ? { topicGroups: groups } : {};
}

export function toSubjectTopics({
  documents,
  subject,
}: {
  documents: ExtractionDocument[];
  subject: ExtractionSubject;
}): Pick<ExamStructure["subjects"][number], "matrix" | "topicGroups" | "topics"> {
  const read = withoutAddedNumbers({
    documents,
    subject: keepStatedSentences({ documents, subject }),
  });

  const stated = findStatedTopics({ documents, subject: read });

  return {
    topics: [...new Set(stated.map((topic) => toTopic(topic)))],
    ...toMatrix({ documents, subject: read }),
    ...toTopicGroups({ documents, stated: new Set(stated), subject: read }),
  };
}
