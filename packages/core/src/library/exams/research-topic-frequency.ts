import "server-only";
import { findBoardTopicFrequency } from "@zoonk/ai/tasks/research/find-board-topic-frequency";
import { findTopicFrequency } from "@zoonk/ai/tasks/research/find-topic-frequency";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { type PastTopicFrequency } from "./blueprint-past-contract";
import { type TopicFrequencyLookup } from "./record-topic-frequency";

/** How the exam's board asks the subject in its other exams, marked so no screen says it's this exam's. */
export async function findBoardSubjectFrequency({
  analytics,
  board,
  exam,
  subjects,
  today,
}: {
  analytics: ResearchAnalytics;
  board: string;
  exam: string;
  subjects: [TopicFrequencyLookup["subjects"][number]];
  today: string;
}): Promise<PastTopicFrequency["subjects"]> {
  const { data } = await findBoardTopicFrequency({ analytics, board, exam, subjects, today });
  return data.subjects.map((subject) => ({ ...subject, scope: "board" }));
}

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
