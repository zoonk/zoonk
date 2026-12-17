import { readDatasetImage } from "@/lib/image-files";
import { evaluateQuestions } from "@zoonk/ai/evaluate/evaluate-questions";
import { listMindMapTexts } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type Experimental_DecisionQuestion } from "ai";
import { toDecisionImage } from "../image-check/decision";
import { type MindMapCheckInput } from "./test-cases";

const EVEN_ODDS = 0.5;

/** A decision model can't transcribe, so it answers for each line of the map's text and for any text beyond it. */
export type MindMapDecisionOutput = { extraText: boolean; flaggedLines: string[] };

function lineQuestion(line: string) {
  return {
    criteria: {
      false:
        "A word of this text is misspelled, garbled, has a missing, extra or swapped letter or a missing or wrong mark on a letter, or the text isn't in the picture.",
      true: "The picture shows this text with every word spelled exactly so.",
    },
    instructions: `Learners study a hand-drawn mind map and learn each word as the picture letters it. Find this text in the picture and compare it letter by letter, including every accent, dot, hook, cedilla and other mark on a letter: «${line}». Capitals, punctuation, spacing and where a line breaks don't matter.`,
    type: "boolean",
  } as const;
}

const EXTRA_TEXT_QUESTION = {
  criteria: {
    false: "Every word in the picture stands for a word of MAP_TEXT, even when it is misspelled.",
    true: "The picture has a word or label that stands for no word of MAP_TEXT at all.",
  },
  instructions:
    "Learners study a hand-drawn mind map. MAP_TEXT lists the text it was meant to show. This question is only about added text: a misspelled or garbled word of MAP_TEXT doesn't count, since other questions check spelling. Ignore single letters, numbers and bullet marks on the small sketches.",
  type: "boolean",
} as const;

export async function checkMindMapByDecision({
  imageFile,
  language,
  model,
  structure,
}: MindMapCheckInput & { model: string }) {
  const data = await readDatasetImage({ fileName: imageFile, taskId: "mind-map-check" });
  const lines = listMindMapTexts({ language, structure });

  const questions: Record<string, Extract<Experimental_DecisionQuestion, { type: "boolean" }>> = {
    extraText: EXTRA_TEXT_QUESTION,
    ...Object.fromEntries(lines.map((line, index) => [`line${index}`, lineQuestion(line)])),
  };

  const run = await evaluateQuestions({
    files: [await toDecisionImage({ data, model })],
    input: { MAP_TEXT: lines.join("\n") },
    model,
    questions,
    task: "evals",
  });

  const probability = (id: string) => run.answers[id]?.probability ?? 0;

  const output: MindMapDecisionOutput = {
    extraText: probability("extraText") >= EVEN_ODDS,
    flaggedLines: lines.filter((_, index) => probability(`line${index}`) < EVEN_ODDS),
  };

  return {
    data: output,
    probabilities: Object.fromEntries(Object.keys(questions).map((id) => [id, probability(id)])),
    systemPrompt: JSON.stringify(questions),
    usage: run.usage,
    userPrompt: imageFile,
  };
}
