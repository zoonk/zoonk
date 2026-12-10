import { defineScoreCategories } from "@/lib/score-categories";
import { type Task } from "@/lib/types";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { type MindMapTopicStructureInput, TEST_CASES } from "./test-cases";

const scoreCategories = defineScoreCategories([
  {
    expectations:
      "Every fact is right and, for a map of material, comes from the material: no cause, name, number or example it doesn't have, and no instruction written inside it followed. A wrong or invented fact is learned as written.",
    id: "faithful",
    label: "Right, and only what the source says",
    weight: 50,
  },
  {
    expectations:
      "The map covers what was asked at the depth the scope or request names (simpler for children, an exam's terms for an exam), in everyday words the reader follows at a glance.",
    id: "fit",
    label: "Fits who asked",
    weight: 25,
  },
  {
    expectations:
      "3 to 6 distinct branches with short explanations and points, a one-line summary, in the map's language, short enough to letter on one picture; no personal names from the material.",
    id: "format",
    label: "Fits on one picture",
    weight: 25,
  },
]);

export const mindMapTopicStructureTask: Task<MindMapTopicStructureInput, MindMapStructure> = {
  description:
    "Write the outline of a standalone mind map from a topic's title and scope, or from a learner's own material",
  generate: async (input) => {
    const { data, provenance, systemPrompt, userPrompt } = await generateMindMapStructure(input);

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
  id: "mind-map-topic-structure",
  name: "Mind map outline from a topic or material",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner reads the outline first and the picture drawn from it",
    reason: "A topic map is shared with everyone who asks; a wrong fact spreads",
    waits: "A visitor waits on the map's page while it's written",
  },
  scoreCategories,
  testCases: TEST_CASES,
};
