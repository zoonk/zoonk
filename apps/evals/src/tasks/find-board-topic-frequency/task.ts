import { type Task } from "@/lib/types";
import {
  type FindBoardTopicFrequencyParams,
  findBoardTopicFrequency,
} from "@zoonk/ai/tasks/research/find-board-topic-frequency";
import { type TopicFrequencyFinding } from "@zoonk/ai/tasks/research/find-topic-frequency";
import { type FindTopicFrequencyExpected, scoreTopicFrequency } from "../find-topic-frequency/task";
import { TEST_CASES } from "./test-cases";

export const findBoardTopicFrequencyTask: Task<
  FindBoardTopicFrequencyParams,
  TopicFrequencyFinding,
  FindTopicFrequencyExpected
> = {
  description:
    "Look up how often an exam's board asks each topic of a subject in its other exams, with the page that counts or ranks them, or leave the subject out",
  generate: findBoardTopicFrequency,
  id: "find-board-topic-frequency",
  latencyBudget: { p50: 40, p95: 70 },
  name: "Find board topic frequency",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code: the planner teaches the topics asked most first, counting these for half",
    reason: "A wrong ranking opens the wrong topics for every learner of the exam",
    waits: "Exam research waits for every subject before it can update the plan",
  },
  score: scoreTopicFrequency,
  testCases: TEST_CASES,
};
