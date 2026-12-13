import "server-only";
import { findTopicFrequency } from "@zoonk/ai/tasks/research/find-topic-frequency";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { type TopicFrequencyLookup } from "./record-topic-frequency";

export async function findSubjectFrequency({
  analytics,
  board,
  exam,
  subjects,
  today,
}: {
  analytics: ResearchAnalytics;
  board: string | null;
  exam: string;
  subjects: [TopicFrequencyLookup["subjects"][number]];
  today: string;
}) {
  const { data } = await findTopicFrequency({ analytics, board, exam, subjects, today });
  return data.subjects;
}
