import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { DEFAULT_REASONING } from "@/lib/models";
import { defineScoreCategories } from "@/lib/score-categories";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { PLAIN_LANGUAGE_CRITERION, readCriteria } from "../plain-language-criterion";
import { checkMindMap } from "./map-checks";
import { type MindMapStructureInput, TEST_CASES } from "./test-cases";

const scoreCategories = defineScoreCategories([
  {
    expectations:
      "Every branch sentence, point, comparison cell, the central idea and the summary say what a lesson says. Compare each with the lessons and notice an example, number, name, cause or claim no lesson states, and a statement a lesson contradicts. The map is what learners review the chapter from, so an added fact is learned as if the course taught it.",
    id: "faithful",
    label: "Only what the lessons teach",
    weight: 45,
  },
  {
    expectations:
      "The branches are the chapter's main ideas, each a different one, in the order the lessons teach them, and every lesson with teaching screens shows up. Each branch's points add an example, fact or rule from the lessons rather than repeat its sentence. The comparison is there only when the lessons compare 2 to 5 things on the same points. Each drawing is one concrete object, in English, that makes its branch recognizable. Notice a lesson left out, two branches on one idea, points that only reword the sentence and a forced comparison: each leaves a hole in what the learner reviews.",
    id: "branches",
    label: "The chapter's ideas, each once",
    weight: 30,
  },
  {
    ...PLAIN_LANGUAGE_CRITERION,
    expectations: `${PLAIN_LANGUAGE_CRITERION.expectations} Every word is lettered on one picture a learner reads on a phone, so each label is taken in at a glance: notice a label that needs a second read, symbols or code a picture can't letter clearly, and a sentence where a few words would do.`,
    weight: 25,
  },
]);

const checkOutput: TaskCodeChecks = ({ output, testCase }) => {
  const { chapter } = testCase.userInput as MindMapStructureInput;
  const structure = JSON.parse(output) as MindMapStructure;

  return { ...checkMindMap({ chapter, structure }), judgedOutput: output };
};

export const mindMapStructureTask: Task<MindMapStructureInput, MindMapStructure> = {
  codeChecks: checkOutput,
  criteria: readCriteria(scoreCategories),
  description:
    "Write a chapter's mind map from its lessons: code checks names, numbers, left-out lessons and label length, then a judge reads the rest",
  generate: async ({ chapter, model, reasoning, useFallback }) => {
    if (reasoning && reasoning !== DEFAULT_REASONING) {
      throw new Error(
        "The mind-map structure runs at its model's default reasoning; pick a plain model id.",
      );
    }

    const { data, provenance, systemPrompt, userPrompt } = await generateMindMapStructure({
      chapter,
      model,
      useFallback,
    });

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
  id: "mind-map-structure",
  name: "Mind map structure",
  priorities: {
    comparison: {
      criteria: {
        branches: "counts",
        faithful: "counts",
        plainLanguage: "counts",
        readable: "counts",
      },
      preference: "canBlock",
      trade: COMPARISON_TRADES.shared,
      weights: { faithful: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "Every learner who opens the chapter's mind map reads it, drawn and as text",
    reason:
      "Written once per chapter and reread by each learner; the drawing's wait dwarfs the text's",
    waits: "A learner who opened the map waits for its text, then its drawing",
  },
  score: ({ output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkOutput({ output: value, testCase }),
      output,
      scoreCategories,
      testCase,
    }),
  scoreCategories,
  testCases: TEST_CASES,
};
