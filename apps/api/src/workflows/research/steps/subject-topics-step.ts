import { readSubjectTopics } from "@zoonk/ai/tasks/research/read-subject-topics";
import { type SubjectTopics, type TopicSubject } from "@zoonk/ai/tasks/research/subject-topics";
import { loadSourceDocuments } from "@zoonk/core/library/sources/load-source-documents";

/**
 * One subject's topics, so a long syllabus never shares one answer with the whole reading. Copied
 * from the text when it's readable, which the topics' check compares with.
 */
export async function readSubjectTopicsStep({
  sourceIds,
  ...input
}: Omit<Parameters<typeof readSubjectTopics>[0], "documents"> & {
  sourceIds: string[];
  subjects: TopicSubject[];
}): Promise<SubjectTopics> {
  "use step";
  const documents = await loadSourceDocuments(sourceIds, { preferText: true });
  const { data } = await readSubjectTopics({ ...input, documents });
  return data;
}
