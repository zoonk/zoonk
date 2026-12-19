import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import {
  type SubjectTopics,
  type TopicSubject,
  applySubjectTopics,
  listTopicSubjects,
} from "@zoonk/ai/tasks/research/subject-topics";

type TopicRead = { earlierUnconfirmed: boolean; subject: number; subjects: TopicSubject[] };

async function readAllTopics({
  readTopics,
  subjects,
  unconfirmedTopics,
  warmTopics,
}: {
  readTopics: (input: TopicRead) => Promise<SubjectTopics>;
  subjects: TopicSubject[];
  unconfirmedTopics: string[];
  warmTopics: () => Promise<void>;
}) {
  if (subjects.length > 1) {
    await warmTopics();
  }

  return Promise.all(
    subjects.map(({ name }, subject) =>
      readTopics({ earlierUnconfirmed: unconfirmedTopics.includes(name), subject, subjects }),
    ),
  );
}

export async function readBlueprintSections({
  extraction,
  readFormats,
  readTopics,
  unconfirmedTopics,
  warmTopics,
}: {
  extraction: BlueprintExtraction;
  readFormats: (draft: BlueprintExtraction) => Promise<BlueprintExtraction>;
  readTopics: (input: TopicRead) => Promise<SubjectTopics>;
  unconfirmedTopics: string[];
  warmTopics: () => Promise<void>;
}) {
  const subjects = listTopicSubjects(extraction);

  const [topics, formatted] = await Promise.all([
    readAllTopics({ readTopics, subjects, unconfirmedTopics, warmTopics }),
    readFormats(extraction),
  ]);

  return applySubjectTopics({ extraction: formatted, found: topics });
}
