import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import { type GenerateConversationScenarioSchema } from "@zoonk/ai/tasks/language/conversation-scenario";
import {
  type GenerateSpeakingMockScenarioParams,
  generateSpeakingMockScenario,
} from "@zoonk/ai/tasks/language/speaking-mock-scenario";
import { checkScenario, scoreScenario } from "../conversation-scenario/scorer";
import { SPEAKING_MOCK_SCENARIO_CRITERIA } from "./criteria";
import { TEST_CASES } from "./test-cases";

export const speakingMockScenarioTask: Task<
  GenerateSpeakingMockScenarioParams,
  GenerateConversationScenarioSchema
> = {
  codeChecks: checkScenario,
  criteria: SPEAKING_MOCK_SCENARIO_CRITERIA,
  description:
    "Write one practice mock of an exam's speaking test: the examiner, their script with the exam's parts, the opening line, objectives and hints",
  generate: generateSpeakingMockScenario,
  id: "speaking-mock-scenario",
  name: "Speaking mock scenario",
  priorities: {
    comparison: {
      criteria: {
        brief: "counts",
        examFit: "counts",
        languages: "counts",
        level: "counts",
        objectives: "counts",
      },
      preference: "separates",
      trade: { ...COMPARISON_TRADES.private, saveSeconds: null },
    },
    distribution: "private",
    first: "cost",
    reads: "A learner reads the mock; a voice model plays the examiner",
    reason: "Personal and usually written ahead: the cheapest model that scored well",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  score: scoreScenario,
  testCases: TEST_CASES,
};
