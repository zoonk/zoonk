import { type TestCase } from "@/lib/types";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { TEST_CASES as DRAWN_CASES } from "../mind-map-image/test-cases";
import { type MindMapCheckExpected, type MindMapCheckInput, type PictureError } from "./test-cases";

export type PlantedCase = {
  errors: PictureError[];
  unsure?: string[];
  id: string;
  language: string;
  structure: MindMapStructure;
};

export function structureOf(caseId: string): Pick<MindMapCheckInput, "language" | "structure"> {
  const found = DRAWN_CASES.find((testCase) => testCase.id === caseId);

  if (!found) {
    throw new Error(`Unknown mind-map-image case: ${caseId}`);
  }

  return { language: found.userInput.language, structure: found.userInput.structure };
}

export function toCheckCase({
  errors,
  id,
  language,
  structure,
  unsure,
}: PlantedCase): TestCase<MindMapCheckExpected, MindMapCheckInput> {
  return {
    expected: { errors, unsure },
    id,
    userInput: { imageFile: `${id}.webp`, language, structure },
  };
}

/** Haiku 5.5's map of the mind-map-structure eval's en-percent-and-interest chapter. */
const PERCENT_AND_INTEREST: MindMapStructure = {
  branches: [
    {
      drawing: "a price tag",
      explanation: "Change divided by the original price, then multiplied by 100.",
      points: ["$20 to $25 is up 25%", "Always divide by the starting price"],
      title: "Percent change",
    },
    {
      drawing: "a ball rolling downhill",
      explanation: "A drop makes the percent change negative.",
      points: ["$80 to $60 is −25%", "Still divide by the $80 start"],
      title: "Falling prices",
    },
    {
      drawing: "a steep hill",
      explanation: "A rise is measured from the lower price.",
      points: ["$50 needs a 100% rise to return", "50% up on $50 only gives $75"],
      title: "Recovering a drop",
    },
    {
      drawing: "a snowball growing downhill",
      explanation: "Interest is added to the balance, then earns interest too.",
      points: ["10% a year: $100, $110, $121", "Next year's interest uses the new balance"],
      title: "Compound interest",
    },
  ],
  centralIdea: "Percents show how much prices and balances change, relative to where they started.",
  comparison: {
    columns: [
      {
        name: "Simple interest",
        points: ["Same amount every year", "Taken on first money only", "$1,300 after 3 years"],
      },
      {
        name: "Compound interest",
        points: ["Grows each year", "Taken on new balance", "$1,331 after 3 years"],
      },
    ],
    title: "Simple vs compound interest",
  },
  summary:
    "Percent change compares a price's change to its start; compound interest adds earned interest to the balance each year.",
  title: "Percent change and compound interest",
};

/**
 * Production's image model drew each of these from a copy of the structure with each `right` word
 * swapped for its `shown` one. Each case lists only the misspellings the picture shows: the model
 * fixed a planted 'eletricas' back to 'elétricas'. The case keeps the right structure, so a reader
 * must report the picture's misspellings.
 */
const PLANTED: PlantedCase[] = [
  {
    errors: [
      { right: "nucleus", shown: "nucelus", within: "Animal cells:" },
      { right: "sunlight", shown: "sunlihgt" },
      { right: "Lysosomes", shown: "Lysosmoes" },
      { right: "membrane", shown: "membrain" },
    ],
    id: "flare-planted-en-cell-structure",
    ...structureOf("en-cell-structure"),
    unsure: ["ana"],
  },
  {
    errors: [
      { right: "água", shown: "agua" },
      { right: "contínua", shown: "continua", within: "Painéis produzem" },
    ],
    id: "flare-planted-pt-solar-energy",
    ...structureOf("pt-solar-energy"),
  },
  {
    errors: [
      { right: "Always", shown: "Allways" },
      { right: "balance", shown: "balanse", within: "Interest is added" },
    ],
    id: "flare-planted-en-percent-and-interest",
    language: "en",
    structure: PERCENT_AND_INTEREST,
  },
];

export const PLANTED_CASES = PLANTED.map((planted) => toCheckCase(planted));
