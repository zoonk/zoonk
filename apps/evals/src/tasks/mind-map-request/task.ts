import { type Task } from "@/lib/types";
import { readMindMapRequest } from "@zoonk/ai/tasks/mind-maps/mind-map-request";
import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import { type MindMapRequestExpected, scoreMindMapRequest } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const mindMapRequestTask: Task<
  { language: string; words: string },
  MindMapRequestReading,
  MindMapRequestExpected
> = {
  description:
    "Read what someone typed into the mind map maker: a shared topic, a personal map or a refusal, with a self-contained title and search terms",
  generate: async (input) => {
    const { data, provenance, systemPrompt, userPrompt } = await readMindMapRequest(input);

    return {
      data,
      systemPrompt,
      usage: {
        inputTokens: provenance.usage.inputTokens,
        outputTokens: provenance.usage.outputTokens,
      },
      userPrompt,
    };
  },
  id: "mind-map-request",
  name: "Mind map request",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "Code decides whether a map is shared and finds maps already made",
    reason:
      "The visitor waits before anything is drawn; a personal request read as a topic would share their words",
    waits: "A visitor waits on the mind map page",
  },
  score: scoreMindMapRequest,
  testCases: TEST_CASES,
};
