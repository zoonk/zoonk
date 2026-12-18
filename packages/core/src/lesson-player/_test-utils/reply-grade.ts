import { type gradeReply } from "@zoonk/ai/tasks/grading/grade-reply";

const RIGHT_PROBABILITY = 0.9;
const WRONG_PROBABILITY = 0.05;

export function replyGrade(isCorrect: boolean): Awaited<ReturnType<typeof gradeReply>> {
  return {
    isCorrect,
    latencyMs: 300,
    model: "google/gemini-decision-2",
    probability: isCorrect ? RIGHT_PROBABILITY : WRONG_PROBABILITY,
    requestedModel: "google/gemini-decision-2",
    state: "done",
    usage: { inputTokens: 400, outputTokens: 1 },
  };
}
