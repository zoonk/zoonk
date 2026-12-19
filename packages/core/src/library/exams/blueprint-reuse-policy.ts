import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type ReusePolicy } from "../sources/source-contract";
import { type FactEntry } from "./blueprint-fact-claims";
import { toKeptFacts } from "./blueprint-kept";

export function toReusePolicy({
  extraction,
  facts,
  supportedIds,
}: {
  extraction: BlueprintExtraction;
  facts: FactEntry[];
  supportedIds: string[];
}): { policy: ReusePolicy; sourceId: string } | null {
  const citation = toKeptFacts({ facts, supportedIds }).get("reusePolicy")?.[0];
  const { pastQuestions } = extraction.reusePolicy;

  if (!citation || pastQuestions === "unknown") {
    return null;
  }

  return {
    policy: { basis: citation.passage, honorTakedowns: true, pastQuestions, termsUrl: null },
    sourceId: citation.sourceId,
  };
}
