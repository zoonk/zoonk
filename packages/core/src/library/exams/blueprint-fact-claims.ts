import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type Citation } from "./blueprint-contract";
import { type ExtractionDocument, type Passage, toClaimSource } from "./blueprint-passages";

export const FORMAT_WORDS: Record<BlueprintExtraction["formats"][number]["kind"], string> = {
  essay: "a written answer in the candidate's own words, such as an essay or a discursive question",
  multipleChoice: "questions answered by picking from what is shown, such as among options",
  numeric:
    "questions the candidate answers by entering an answer of their own, such as a number, rather than choosing one",
  oral: "an oral exam",
  other: "other questions",
  practical: "a practical test",
  shortAnswer:
    "questions answered by writing or typing a short answer, such as a word, a value, a sentence, or a table or blank to fill in",
  trueFalse: "items judged true or false (right or wrong)",
};

export function describePoints(points: number): string {
  return `${points} ${points === 1 ? "point" : "points"}`;
}

/**
 * A settled claim is kept once its passage is found, without the cited-fact check: a learner's own
 * notes cover the subjects they name, and the stored reading of the same documents already confirmed
 * it, so a rare refusal would leave a learner without a plan or without a module they study.
 */
type Claim = { id: string; settled?: boolean; statement: string };

export type FactEntry = Claim & { citations: Citation[]; found: boolean };

export type FactSource = {
  documents: ExtractionDocument[];
  exam?: string;
  extraction: BlueprintExtraction;
  found: Passage[];
  /** The learner's own material (notes, slides, an old exam) rather than an exam's notice. */
  material?: boolean;
};

export function toFacts({
  claims,
  documents,
  passages,
}: {
  claims: (Claim | false)[];
  documents: ExtractionDocument[];
  passages: Passage[];
}): FactEntry[] {
  const source = toClaimSource({ documents, passages });

  return claims.filter((claim) => claim !== false).map((claim) => ({ ...claim, ...source }));
}
