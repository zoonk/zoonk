import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import {
  type SubjectTopics,
  type TopicSubject,
  applySubjectTopics,
  listTopicSubjects,
} from "@zoonk/ai/tasks/research/subject-topics";

type TopicRead = { earlierUnconfirmed: boolean; subject: number; subjects: TopicSubject[] };

/**
 * Gemini never reads a cache that a call sent at the same time writes, so the first subject is read
 * alone and the rest read the documents from its cache (`readSubjectTopics`).
 */
async function readAllTopics({
  readTopics,
  subjects,
  unconfirmedTopics,
}: {
  readTopics: (input: TopicRead) => Promise<SubjectTopics>;
  subjects: TopicSubject[];
  unconfirmedTopics: string[];
}) {
  const [first, ...rest] = subjects.map(
    ({ name }, subject) =>
      () =>
        readTopics({ earlierUnconfirmed: unconfirmedTopics.includes(name), subject, subjects }),
  );

  if (!first) {
    return [];
  }

  const firstTopics = await first();
  return [firstTopics, ...(await Promise.all(rest.map((read) => read())))];
}

export async function readBlueprintSections({
  extraction,
  readFormats,
  readTopics,
  unconfirmedTopics,
}: {
  extraction: BlueprintExtraction;
  readFormats: (draft: BlueprintExtraction) => Promise<BlueprintExtraction>;
  readTopics: (input: TopicRead) => Promise<SubjectTopics>;
  unconfirmedTopics: string[];
}) {
  const subjects = listTopicSubjects(extraction);

  const [topics, formatted] = await Promise.all([
    readAllTopics({ readTopics, subjects, unconfirmedTopics }),
    readFormats(extraction),
  ]);

  return applySubjectTopics({ extraction: formatted, found: topics });
}
