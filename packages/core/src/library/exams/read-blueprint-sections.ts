import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import {
  type SubjectTopics,
  type TopicSubject,
  applySubjectTopics,
  listTopicSubjects,
} from "@zoonk/ai/tasks/research/subject-topics";

type TopicRead = { earlierUnconfirmed: boolean; subject: number; subjects: TopicSubject[] };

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
    Promise.all(
      subjects.map(({ name }, subject) =>
        readTopics({ earlierUnconfirmed: unconfirmedTopics.includes(name), subject, subjects }),
      ),
    ),
    readFormats(extraction),
  ]);

  return applySubjectTopics({ extraction: formatted, found: topics });
}
