import { type Task } from "@/lib/types";
import {
  type SuggestProfileToolsInput,
  type SuggestProfileToolsSchema,
  suggestProfileTools,
} from "@zoonk/ai/tasks/profile/suggest-profile-tools";
import { SUGGEST_PROFILE_TOOLS_CRITERIA } from "./criteria";
import {
  type SuggestProfileToolsExpected,
  checkSuggestProfileTools,
  scoreSuggestProfileTools,
} from "./scorer";
import { TEST_CASES } from "./test-cases";

export const suggestProfileToolsTask: Task<
  SuggestProfileToolsInput,
  SuggestProfileToolsSchema,
  SuggestProfileToolsExpected
> = {
  codeChecks: checkSuggestProfileTools,
  criteria: SUGGEST_PROFILE_TOOLS_CRITERIA,
  description:
    "Suggest the apps and tools a learner most likely uses, from their job, studies, goals and country",
  generate: suggestProfileTools,
  id: "suggest-profile-tools",
  name: "Suggest profile tools",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "A learner chooses from the suggested tools",
    reason: "Suggestions should fit the job and cost little for each learner",
    waits: "The suggestions are prepared alongside profile setup",
  },
  score: scoreSuggestProfileTools,
  testCases: TEST_CASES,
};
