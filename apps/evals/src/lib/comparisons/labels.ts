import { type Decision, type Direction } from "@/lib/comparisons/decision-schema";
import { type Reader, type Variant } from "@/lib/comparisons/schemas";
import { getModelById, getReasoningLabel, parseReasoning } from "@/lib/models";

export type Side = "incumbent" | "challenger";

const SIDE_LABELS: Record<Side, string> = { challenger: "Challenger", incumbent: "Current" };

export const OUTCOME_LABELS: Record<Decision["outcome"], string> = {
  "insufficient evidence": "Not enough evidence yet",
  "neither qualifies": "Neither qualifies",
  "owner review": "Ask the owner whether the gain is worth the extra cost",
  retain: "Keep the current model",
  switch: "Switch to the challenger",
};

export const DIRECTION_LABELS: Record<Direction, string> = {
  challenger: "Challenger",
  incumbent: "Current",
  split: "Split",
  tie: "Tie",
  unresolved: "Unresolved",
};

const FAMILY_LABELS: Record<Reader["family"], string> = {
  anthropic: "Claude",
  google: "Gemini",
  openai: "GPT",
  owner: "You",
};

export function familyLabel(family: string): string {
  return FAMILY_LABELS[family] ?? family;
}

export function preferenceLeanLabel(side: Side): string {
  return `Among reads that picked a side, every model family favored the ${SIDE_LABELS[side].toLowerCase()} model.`;
}

function modelName(model: string): string {
  return model.split("/").at(-1) ?? model;
}

export function variantName(variant: Variant): string {
  const reasoning = parseReasoning(variant.reasoning);
  const model = getModelById(variant.model);
  const name = model?.name ?? modelName(variant.model);

  if (model?.kind !== "generation") {
    return name;
  }

  const label = reasoning ? getReasoningLabel(reasoning) : variant.reasoning;
  return `${name} (${label})`;
}

const languageNames = new Intl.DisplayNames(["en"], { fallback: "code", type: "language" });

export function languageName(code: string): string {
  return languageNames.of(code) ?? code;
}
