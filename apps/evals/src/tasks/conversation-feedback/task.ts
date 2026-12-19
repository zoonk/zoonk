import { LEARNER_INSTRUCTIONS } from "@/lib/comparisons/learner-instructions";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import {
  type WriteConversationFeedbackParams,
  type WriteConversationFeedbackSchema,
  writeConversationFeedback,
} from "@zoonk/ai/tasks/language/conversation-feedback";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { CONVERSATION_FEEDBACK_CRITERIA } from "./criteria";
import { checkConversationFeedbackOutput, scoreConversationFeedback } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const conversationFeedbackTask: Task<
  WriteConversationFeedbackParams,
  WriteConversationFeedbackSchema
> = {
  codeChecks: checkConversationFeedbackOutput,
  criteria: [...CONVERSATION_FEEDBACK_CRITERIA, PLAIN_LANGUAGE_CRITERION, LEARNER_INSTRUCTIONS],
  description:
    "Write feedback after a live call: what came across, every mistake and likely word confusions",
  generate: writeConversationFeedback,
  id: "conversation-feedback",
  latencyBudget: { p50: 8, p95: 18 },
  name: "Conversation feedback",
  priorities: {
    comparison: {
      criteria: {
        fix: "counts",
        honesty: "counts",
        language: "counts",
        learnerInstructions: "disqualifies",
        plainLanguage: "counts",
        tone: "counts",
      },
      preference: "separates",
      trade: COMPARISON_TRADES.private,
      weights: { fix: 3, honesty: 3, tone: 3 },
    },
    distribution: "private",
    first: "latency",
    reads: "A learner reads it right after a call",
    reason:
      "The learner waits on a full review. Within the wait budget, favor complete corrections and true explanations.",
    waits: "A learner waits right after the call ends",
  },
  score: scoreConversationFeedback,
  testCases: TEST_CASES,
};
