import { type Task } from "@/lib/types";
import {
  type NameTopicsParams,
  type TopicName,
  nameTopics,
} from "@zoonk/ai/tasks/schools/name-topics";
import { type NameTopicsExpected, checkNameTopics } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const nameTopicsTask: Task<NameTopicsParams, (TopicName | null)[], NameTopicsExpected> = {
  codeChecks: checkNameTopics,
  description: "Give each topic of a school's curriculum a short name and a picture",
  generate: nameTopics,
  id: "name-topics",
  name: "Name topics",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Every teacher of the school, on the cards of their year",
    reason:
      "A name that says something else sends a teacher to the wrong topic, and the same picture on every card tells none apart",
    waits: "Nobody: the topics show their own words until it's done",
  },
  testCases: TEST_CASES,
};
